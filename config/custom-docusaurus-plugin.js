const { getAssetOrigin } = require('./asset-origin');
const {enabled, SharedAssetsPlugin} = require('../scripts/publish/shared-assets.cjs');
const {BootstrapAssetsPlugin} = require('../scripts/publish/bootstrap.cjs');
const {entryOptions} = require('../scripts/i18n/locale-entry.cjs');
const TerserPlugin = require('terser-webpack-plugin');
const path = require('node:path');

// Docusaurus 3.6 emits 8-hex-char [contenthash:8] chunk names while Rspack's
// RealContentHashPlugin replaces old chunk hashes via raw substring matching
// across emitted assets (web-infra-dev/rspack#8474). With thousands of chunks
// per locale, an 8-char hash can match a substring inside a 32-char MD4 asset
// URL and silently rewrite it. Widening to 16 hex chars uses the full 64-bit
// xxhash64 digest while preserving immutable CDN caching and cross-locale dedup.
const widenContentHash = value => typeof value === 'string'
    ? value.replace(/\[contenthash:8\]/g, '[contenthash:16]')
    : value;

function widenCssExtractPlugins(plugins) {
    if (!Array.isArray(plugins)) return null;
    let changed = false;
    const next = plugins.map(entry => {
        const name = entry?.constructor?.name;
        if (!['CssExtractRspackPlugin', 'MiniCssExtractPlugin'].includes(name) || !entry.options) return entry;
        const filename = widenContentHash(entry.options.filename);
        const chunkFilename = widenContentHash(entry.options.chunkFilename);
        if (filename === entry.options.filename && chunkFilename === entry.options.chunkFilename) return entry;
        changed = true;
        return new entry.constructor({...entry.options, filename, chunkFilename});
    });
    return changed ? next : null;
}

function clientMinimizers(config) {
    return config.optimization.minimizer.map(minimizer => {
        if (minimizer.name !== 'SwcJsMinimizerRspackPlugin') return minimizer;
        // The production Korean entry/runtime contained an unquoted route
        // hash (929b5da3), preventing hydration. Avoid the pinned Rspack/SWC
        // JS minimizer; keep Rspack and CSS on their existing build paths.
        return new TerserPlugin({
            extractComments: false,
            parallel: process.env.TERSER_PARALLEL === 'false' ? false
                : parseInt(process.env.TERSER_PARALLEL, 10) > 0
                    ? parseInt(process.env.TERSER_PARALLEL, 10) : true,
            terserOptions: {
                parse: {ecma: 2020},
                compress: {ecma: 5},
                mangle: {safari10: true},
                // The site and assets are UTF-8. Keeping translated strings
                // avoids expanding each CJK character into six ASCII bytes.
                format: {ecma: 5, comments: false, ascii_only: false},
            },
        });
    });
}

module.exports = function (context, options) {
    return {
        name: 'custom-docusaurus-plugin',
        configureWebpack(config, isServer, utils) {
            // The resolved base URL also handles single-locale previews, where
            // Docusaurus deliberately omits the locale prefix.
            const localePublicPath = enabled() ? '/' : context.siteConfig.baseUrl;
            // An empty origin serves this build's assets locally. Unset keeps
            // the production CDN. Worker bootstrap always stays same-origin.
            const assetOrigin = getAssetOrigin();
            const generated = config.resolve?.alias?.['@generated'] ?? context.generatedFilesDir;
            const registry = typeof generated === 'string' ? path.join(generated, 'registry.js') : null;
            const link = require.resolve('@docusaurus/core/lib/client/exports/Link.js');
            const rules = [{enforce: 'pre', test: file => path.resolve(file) === link,
                use: [{loader: require.resolve('../scripts/publish/link-preload-loader.cjs')}]}];
            if (config.mode === 'production' && registry) rules.push({
                enforce: 'pre',
                test: file => path.resolve(file) === registry,
                use: [{loader: require.resolve('../scripts/publish/registry-loader.cjs')}],
            });
            if (!isServer && config.mode === 'production') {
                const worker = require.resolve('@yang1666204/docusaurus-search-local/dist/client/client/theme/worker.js');
                rules.push({enforce: 'pre', test: file => path.resolve(file) === worker,
                    use: [{loader: require.resolve('../scripts/i18n/search-worker-loader.cjs'),
                        options: {assetOrigin, siteOrigin: context.siteConfig.url ?? ''}}]});
            }

            const isProd = config.mode === 'production';
            const updatedPlugins = isProd ? widenCssExtractPlugins(config.plugins) : null;
            const addedPlugins = enabled() ? [new SharedAssetsPlugin(),
                ...(!isServer ? [new BootstrapAssetsPlugin(context.siteDir,entryOptions(context))] : [])] : [];
            const mergeStrategy = {};
            if (!isServer && isProd) mergeStrategy['optimization.minimizer'] = 'replace';
            if (updatedPlugins) mergeStrategy.plugins = 'replace';

            return {
                module: {rules},
                ...(Object.keys(mergeStrategy).length ? {mergeStrategy} : {}),
                ...(isProd ? {
                    // Server SSR bundles are ephemeral and never published;
                    // disabling realContentHash avoids running Rspack's
                    // substring replacement pass on rendered HTML/asset strings.
                    optimization: isServer
                        ? {realContentHash: false}
                        : {minimizer: clientMinimizers(config)},
                } : {}),
                plugins: updatedPlugins ? [...updatedPlugins, ...addedPlugins] : addedPlugins,
                ...(enabled() && config.cache ? {cache:{...config.cache,name:`${config.cache.name}-publish-v1`}} : {}),
                output: {
                    ...config.output,
                    ...(isProd && config.output?.filename !== undefined ? {filename: widenContentHash(config.output.filename)} : {}),
                    ...(isProd && config.output?.chunkFilename !== undefined ? {chunkFilename: widenContentHash(config.output.chunkFilename)} : {}),
                    publicPath: `${assetOrigin}${localePublicPath}`,
                    // Keep general assets on CDN, but force worker chunks to same-origin
                    // to satisfy browser worker same-origin policy for Search worker bootstrap.
                    workerPublicPath: localePublicPath,
                },
            };
        },
    };
};
