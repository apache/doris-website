import React, { type ComponentProps, type JSX, useEffect, useMemo } from 'react';
import clsx from 'clsx';
import { ThemeClassNames, useThemeConfig, usePrevious, Collapsible, useCollapsible } from '@docusaurus/theme-common';
import { isSamePath } from '@docusaurus/theme-common/internal';
import {
    isActiveSidebarItem,
    findFirstSidebarItemLink,
    useActivePlugin,
    useActiveVersion,
    useDocSidebarItemsExpandedState,
} from '@docusaurus/plugin-content-docs/client';
import Link from '@docusaurus/Link';
import { translate } from '@docusaurus/Translate';
import useIsBrowser from '@docusaurus/useIsBrowser';
import DocSidebarItems from '@theme/DocSidebarItems';
import type { Props } from '@theme/DocSidebarItem/Category';
import { supportsDocsDomainNavigation } from '@site/src/utils/docs-sidebar-scope';

import './style.scss';

// DocSidebarItems passes the visible sibling count through the theme's item dispatcher.
declare module '@theme/DocSidebarItem' {
    interface Props {
        readonly length?: number;
    }
}

// If we navigate to a category and it becomes active, it should automatically
// expand itself
function useAutoExpandActiveCategory({
    isActive,
    collapsed,
    updateCollapsed,
}: {
    isActive: boolean;
    collapsed: boolean;
    updateCollapsed: (b: boolean) => void;
}) {
    const wasActive = usePrevious(isActive);
    useEffect(() => {
        const justBecameActive = isActive && !wasActive;
        if (justBecameActive && collapsed) {
            updateCollapsed(false);
        }
    }, [isActive, wasActive, collapsed, updateCollapsed]);
}

/**
 * When a collapsible category has no link, we still link it to its first child
 * during SSR as a temporary fallback. This allows to be able to navigate inside
 * the category even when JS fails to load, is delayed or simply disabled
 * React hydration becomes an optional progressive enhancement
 * see https://github.com/facebookincubator/infima/issues/36#issuecomment-772543188
 * see https://github.com/facebook/docusaurus/issues/3030
 */
function useCategoryHrefWithSSRFallback(item: Props['item']): string | undefined {
    const isBrowser = useIsBrowser();
    return useMemo(() => {
        if (item.href && !item.linkUnlisted) {
            return item.href;
        }
        // In these cases, it's not necessary to render a fallback
        // We skip the "findFirstCategoryLink" computation
        if (isBrowser || !item.collapsible) {
            return undefined;
        }
        return findFirstSidebarItemLink(item);
    }, [item, isBrowser]);
}

function CollapseButton({
    collapsed,
    categoryLabel,
    onClick,
}: {
    collapsed: boolean;
    categoryLabel: string;
    onClick: ComponentProps<'button'>['onClick'];
}) {
    return (
        <button
            aria-label={
                collapsed
                    ? translate(
                          {
                              id: 'theme.DocSidebarItem.expandCategoryAriaLabel',
                              message: "Expand sidebar category '{label}'",
                              description: 'The ARIA label to expand the sidebar category',
                          },
                          { label: categoryLabel },
                      )
                    : translate(
                          {
                              id: 'theme.DocSidebarItem.collapseCategoryAriaLabel',
                              message: "Collapse sidebar category '{label}'",
                              description: 'The ARIA label to collapse the sidebar category',
                          },
                          { label: categoryLabel },
                      )
            }
            aria-expanded={!collapsed}
            type="button"
            className="clean-btn menu__caret"
            onClick={onClick}
        />
    );
}

export default function DocSidebarItemCategory({
    item,
    onItemClick,
    activePath,
    level,
    index,
    length,
    ...props
}: Props): JSX.Element {
    const activePlugin = useActivePlugin();
    const activeVersion = useActiveVersion(activePlugin?.pluginId);
    const isMainDocs = activePlugin?.pluginId === 'default';
    const usesDomainNavigation = supportsDocsDomainNavigation(activePlugin?.pluginId, activeVersion?.name);
    const { items, label, collapsible, className, href } = item;
    const {
        docs: {
            sidebar: { autoCollapseCategories },
        },
    } = useThemeConfig();
    const hrefWithSSRFallback = useCategoryHrefWithSSRFallback(item);

    const isActive = isActiveSidebarItem(item, activePath);
    const isCurrentPage = isSamePath(href, activePath);

    const { collapsed, setCollapsed } = useCollapsible({
        // Active categories are always initialized as expanded. The default
        // (`item.collapsed`) is only used for non-active categories.
        initialState: () => {
            if (!collapsible) {
                return false;
            }
            return isActive ? false : item.collapsed;
        },
    });

    const { expandedItem, setExpandedItem } = useDocSidebarItemsExpandedState();
    // Use this instead of `setCollapsed`, because it is also reactive
    const updateCollapsed = (toCollapsed: boolean = !collapsed) => {
        setExpandedItem(toCollapsed ? null : index);
        setCollapsed(toCollapsed);
    };
    useAutoExpandActiveCategory({ isActive, collapsed, updateCollapsed });
    useEffect(() => {
        if (collapsible && expandedItem != null && expandedItem !== index && autoCollapseCategories) {
            setCollapsed(true);
        }
    }, [collapsible, expandedItem, index, setCollapsed, autoCollapseCategories]);

    return (
        <li
            className={clsx(
                ThemeClassNames.docs.docSidebarItemCategory,
                ThemeClassNames.docs.docSidebarItemCategoryLevel(level),
                'menu__list-item',
                {
                    'menu__list-item--collapsed': collapsed,
                },
                className,
            )}
        >
            {!(level === 1 && usesDomainNavigation) && (
                <div
                    className={clsx('menu__list-item-collapsible', {
                        'menu__list-item-collapsible--active': isCurrentPage,
                    })}
                >
                    <Link
                        className={clsx('menu__link', {
                            'menu__link--sublist': collapsible,
                            'menu__link--sublist-caret': !href && collapsible,
                            'menu__link--active': isActive,
                        })}
                        onClick={
                            collapsible
                                ? e => {
                                      onItemClick?.(item);
                                      if (href) {
                                          if (isCurrentPage) {
                                              // When already on this doc, toggle expand/collapse on text click
                                              e.preventDefault();
                                              updateCollapsed();
                                          } else {
                                              // When navigating to this doc, just ensure it's expanded
                                              updateCollapsed(false);
                                          }
                                      } else {
                                          // No href: behave like a pure toggle button
                                          e.preventDefault();
                                          updateCollapsed();
                                      }
                                  }
                                : () => {
                                      onItemClick?.(item);
                                  }
                        }
                        aria-current={isCurrentPage ? 'page' : undefined}
                        role={collapsible && !href ? 'button' : undefined}
                        aria-expanded={collapsible && !href ? !collapsed : undefined}
                        href={collapsible ? hrefWithSSRFallback ?? '#' : hrefWithSSRFallback}
                        {...props}
                    >
                        {label}
                    </Link>
                    {href && collapsible && (
                        <CollapseButton
                            collapsed={collapsed}
                            categoryLabel={label}
                            onClick={e => {
                                e.preventDefault();
                                updateCollapsed();
                            }}
                        />
                    )}
                </div>
            )}

            <Collapsible
                lazy
                as="ul"
                className={`menu__list ${level === 1 ? 'menu__list_level_2' : ''} ${level === 1 && !isMainDocs && !usesDomainNavigation ? 'community_level_2' : ''} `}
                collapsed={collapsed}
            >
                <DocSidebarItems
                    items={items}
                    tabIndex={collapsed ? -1 : 0}
                    onItemClick={onItemClick}
                    activePath={activePath}
                    level={level + 1}
                />
            </Collapsible>
            {level === 1 && length !== undefined && index !== length - 1 && isMainDocs ? <div className="divider"></div> : null}
        </li>
    );
}
