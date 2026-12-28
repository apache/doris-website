// Keep the optimizations enabled by the previous Docusaurus release.
// In 3.10, "true" also opts into threaded SSG, persistent caching and eager Git history.
module.exports = {
    swcJsLoader: true,
    swcJsMinimizer: true,
    swcHtmlMinimizer: true,
    lightningCssMinimizer: true,
    mdxCrossCompilerCache: true,
    rspackBundler: true,
};
