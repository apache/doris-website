(function () {
    function isBrandTheme(theme) {
        return [
            'doris',
            'golden',
            'blue',
            'read',
            'yellow-blue',
            'purple',
            'yellow-black',
            'sky',
        ].indexOf(theme) !== -1;
    }

    function applyParentTheme() {
        if (window.parent === window) return;
        try {
            var root = window.parent.document.documentElement;
            var parentStyle = window.parent.getComputedStyle(root);
            var tokens = [
                '--brand-primary',
                '--brand-primary-dark',
                '--brand-primary-darker',
                '--brand-primary-tint',
                '--brand-primary-glow',
                '--brand-primary-glow-rgb',
                '--brand-primary-soft',
                '--brand-primary-muted',
                '--brand-accent',
                '--brand-accent-rgb',
                '--brand-accent-bright',
                '--brand-cream',
                '--brand-cream-light',
                '--brand-surface-callout',
                '--brand-ink',
                '--brand-ink-rgb',
            ].reduce(function (tokens, token) {
                tokens[token] = parentStyle.getPropertyValue(token).trim();
                return tokens;
            }, {});
            if (tokens['--brand-primary']) apply(root.dataset.brandTheme || 'sky', tokens);
        } catch (error) {
            // Cross-origin frames keep their standalone styles.
        }
    }

    function apply(theme, tokens) {
        if (isBrandTheme(theme)) {
            document.documentElement.dataset.brandTheme = theme;
        }
        Object.keys(tokens || {}).forEach(function (token) {
            document.documentElement.style.setProperty(token, tokens[token]);
        });
    }

    applyParentTheme();

    window.addEventListener('message', function (event) {
        if (event.origin !== window.location.origin) return;
        if (event.data && event.data.type === 'brand-theme-change') {
            apply(event.data.theme, event.data.tokens);
        }
    });
})();
