const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const rspack = require('@rspack/core');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const {applyConfigureWebpack} = require('@docusaurus/core/lib/webpack/configure.js');
const createPlugin = require('../../../config/custom-docusaurus-plugin.js');

function runRspack(config) {
    return new Promise((resolve, reject) => {
        const compiler = rspack(config);
        compiler.run((error, stats) => {
            if (error) return compiler.close(() => reject(error));
            if (stats.hasErrors()) return compiler.close(() => reject(new Error(stats.toString({all: false, errors: true}))));
            compiler.close(closeError => closeError ? reject(closeError) : resolve(stats));
        });
    });
}

test('production builds widen 8-char JS and CSS content hashes to 16 chars and disable SSR realContentHash', () => {
    const plugin = createPlugin({siteConfig: {baseUrl: '/zh-CN/'}});
    for (const CssPlugin of [rspack.CssExtractRspackPlugin, MiniCssExtractPlugin]) {
        const marker = {apply() {}};
        const css = new CssPlugin({
            filename: 'assets/css/[name].[contenthash:8].css',
            chunkFilename: 'assets/css/[name].[contenthash:8].css',
            ignoreOrder: true,
        });
        const clientBase = {
            mode: 'production',
            output: {
                filename: 'assets/js/[name].[contenthash:8].js',
                chunkFilename: 'assets/js/[name].[contenthash:8].js',
            },
            optimization: {minimizer: [new rspack.SwcJsMinimizerRspackPlugin()]},
            plugins: [marker, css],
        };
        const client = applyConfigureWebpack({
            configureWebpack: plugin.configureWebpack,
            config: clientBase,
            isServer: false,
        });
        assert.equal(client.output.filename, 'assets/js/[name].[contenthash:16].js');
        assert.equal(client.output.chunkFilename, 'assets/js/[name].[contenthash:16].js');
        assert.equal(client.optimization.realContentHash, undefined);
        assert.equal(client.plugins[0], marker);
        assert(client.plugins[1] instanceof CssPlugin);
        assert.equal(client.plugins[1].options.filename, 'assets/css/[name].[contenthash:16].css');
        assert.equal(client.plugins[1].options.chunkFilename, 'assets/css/[name].[contenthash:16].css');
        assert.equal(client.plugins[1].options.ignoreOrder, true);
        // Original plugin options remain unmutated.
        assert.equal(css.options.filename, 'assets/css/[name].[contenthash:8].css');

        const serverBase = {
            mode: 'production',
            output: {
                filename: 'server.bundle.js',
                chunkFilename: 'assets/js/[name].[contenthash:8].js',
            },
            plugins: [marker, css],
        };
        const server = applyConfigureWebpack({
            configureWebpack: plugin.configureWebpack,
            config: serverBase,
            isServer: true,
        });
        assert.equal(server.output.filename, 'server.bundle.js');
        assert.equal(server.output.chunkFilename, 'assets/js/[name].[contenthash:16].js');
        assert.equal(server.optimization.realContentHash, false);
        assert.equal(server.plugins[1].options.filename, 'assets/css/[name].[contenthash:16].css');
        assert.equal(server.plugins[1].options.chunkFilename, 'assets/css/[name].[contenthash:16].css');

        const dev = applyConfigureWebpack({
            configureWebpack: plugin.configureWebpack,
            config: {...clientBase, mode: 'development'},
            isServer: false,
        });
        assert.equal(dev.output.filename, 'assets/js/[name].[contenthash:8].js');
        assert.equal(dev.plugins[1].options.filename, 'assets/css/[name].[contenthash:8].css');
    }
});

test('widened content hashes prevent Rspack realContentHash from corrupting 32-char asset URLs', async t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'doris-real-content-hash-'));
    t.after(() => fs.rmSync(root, {recursive: true, force: true}));
    fs.writeFileSync(path.join(root, 'chunk.js'), 'export const label = "async chunk";\n');
    fs.writeFileSync(path.join(root, 'style.css'), '.box { color: #123456; }\n');
    fs.writeFileSync(path.join(root, 'entry.js'), 'import "./style.css";\nexport const load = () => import("./chunk.js");\n');

    // Discover the initial 8-hex-char placeholder hash that Rspack assigns to chunk.js.
    const probeDir = path.join(root, 'probe');
    await runRspack({
        mode: 'production',
        context: root,
        entry: './entry.js',
        output: {
            path: probeDir,
            filename: 'assets/js/[name].[contenthash:8].js',
            chunkFilename: 'assets/js/[name].[contenthash:8].js',
            hashFunction: 'xxhash64',
        },
        module: {rules: [{test: /\.css$/, use: [rspack.CssExtractRspackPlugin.loader, require.resolve('css-loader')]}]},
        plugins: [new rspack.CssExtractRspackPlugin({
            filename: 'assets/css/[name].[contenthash:8].css',
            chunkFilename: 'assets/css/[name].[contenthash:8].css',
        })],
        optimization: {minimize: false, realContentHash: false},
    });
    const probeChunk = fs.readdirSync(path.join(probeDir, 'assets/js')).find(file => !file.startsWith('main.'));
    const collidingPrefix = probeChunk.split('.')[1];
    assert.match(collidingPrefix, /^[0-9a-f]{8}$/);

    // Embed a 32-char compiled asset URL containing that exact 8-char chunk hash.
    const assetUrl = `https://assets-cdn.selectdb.com/site/assets/shared/326352a5581f27b587ff6${collidingPrefix}ee4.png`;
    fs.writeFileSync(
        path.join(root, 'entry.js'),
        `import "./style.css";\nexport const image = ${JSON.stringify(assetUrl)};\nexport const load = () => import("./chunk.js");\n`,
    );

    // Baseline: unpatched [contenthash:8] with realContentHash corrupts the URL.
    const brokenDir = path.join(root, 'broken');
    await runRspack({
        mode: 'production',
        context: root,
        entry: './entry.js',
        output: {
            path: brokenDir,
            filename: 'assets/js/[name].[contenthash:8].js',
            chunkFilename: 'assets/js/[name].[contenthash:8].js',
            hashFunction: 'xxhash64',
        },
        module: {rules: [{test: /\.css$/, use: [rspack.CssExtractRspackPlugin.loader, require.resolve('css-loader')]}]},
        plugins: [new rspack.CssExtractRspackPlugin({
            filename: 'assets/css/[name].[contenthash:8].css',
            chunkFilename: 'assets/css/[name].[contenthash:8].css',
        })],
        optimization: {minimize: false},
    });
    const brokenMain = fs.readdirSync(path.join(brokenDir, 'assets/js')).find(file => file.startsWith('main.'));
    assert(!fs.readFileSync(path.join(brokenDir, 'assets/js', brokenMain), 'utf8').includes(assetUrl),
        'Expected unpatched Rspack [contenthash:8] + realContentHash to reproduce substring corruption');

    // Patched: custom-docusaurus-plugin preserves the URL in both client and server builds.
    const plugin = createPlugin({siteDir: root, siteConfig: {baseUrl: '/'}});
    for (const isServer of [false, true]) {
        const outDir = path.join(root, isServer ? 'server' : 'client');
        const base = {
            mode: 'production',
            context: root,
            target: isServer ? 'node20' : 'web',
            entry: './entry.js',
            output: {
                path: outDir,
                filename: isServer ? 'server.bundle.js' : 'assets/js/[name].[contenthash:8].js',
                chunkFilename: 'assets/js/[name].[contenthash:8].js',
                hashFunction: 'xxhash64',
                ...(isServer ? {library: {type: 'commonjs2'}} : {}),
            },
            module: {rules: [{test: /\.css$/, use: [rspack.CssExtractRspackPlugin.loader, require.resolve('css-loader')]}]},
            plugins: [new rspack.CssExtractRspackPlugin({
                filename: 'assets/css/[name].[contenthash:8].css',
                chunkFilename: 'assets/css/[name].[contenthash:8].css',
            })],
            optimization: {minimize: false, minimizer: []},
        };
        const merged = applyConfigureWebpack({
            configureWebpack: plugin.configureWebpack,
            config: base,
            isServer,
        });
        await runRspack(merged);

        const entryPath = isServer
            ? path.join(outDir, 'server.bundle.js')
            : path.join(outDir, 'assets/js', fs.readdirSync(path.join(outDir, 'assets/js')).find(file => file.startsWith('main.')));
        const entryCode = fs.readFileSync(entryPath, 'utf8');
        assert(entryCode.includes(assetUrl), `Expected ${isServer ? 'server' : 'client'} bundle to preserve compiled asset URL`);

        const jsFiles = fs.readdirSync(path.join(outDir, 'assets/js'));
        assert(jsFiles.length > 0 && jsFiles.every(file => /\.[0-9a-f]{16}\.js$/.test(file)),
            `Expected 16-hex-char JS filenames, got: ${jsFiles.join(', ')}`);
        const cssFiles = fs.readdirSync(path.join(outDir, 'assets/css'));
        assert(cssFiles.length > 0 && cssFiles.every(file => /\.[0-9a-f]{16}\.css$/.test(file)),
            `Expected 16-hex-char CSS filenames, got: ${cssFiles.join(', ')}`);
    }
});
