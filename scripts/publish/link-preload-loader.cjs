// Docusaurus 3.6 prefetches every internal link entering the viewport. Keep
// the native router and preload on interaction, including keyboard focus.
module.exports = function linkPreloadLoader(source) {
    const viewport = '    const IOSupported = ExecutionEnvironment.canUseIntersectionObserver;';
    const interaction = '    const onInteractionEnter = () => {';
    const effect = '    useEffect(() => {';
    const anchor = '    // It is simple local anchor link targeting current page?';
    const props = 'onTouchStart={onInteractionEnter} innerRef={handleRef}';
    const start = source.indexOf(viewport);
    const keep = source.indexOf(interaction, start);
    const remove = source.indexOf(effect, keep);
    const end = source.indexOf(anchor, remove);
    if (start < 0 || keep < 0 || remove < 0 || end < 0 || source.split(props).length !== 2
        || !source.slice(start, keep).includes('window.docusaurus.prefetch(targetLink)')
        || !source.slice(remove, end).includes('window.docusaurus.prefetch(targetLink)')) {
        throw new Error('Unexpected Docusaurus Link implementation; revalidate intent-only loading');
    }
    return (source.slice(0, start) + source.slice(keep, remove) + source.slice(end))
        .replace('useEffect, useImperativeHandle', 'useImperativeHandle')
        .replace("import ExecutionEnvironment from './ExecutionEnvironment';\n", '')
        .replace(props, 'onTouchStart={onInteractionEnter} onFocus={event => { props.onFocus?.(event); onInteractionEnter(); }} innerRef={innerRef}');
};
