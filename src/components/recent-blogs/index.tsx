import React from 'react';
import Link from '@docusaurus/Link';
import {usePluginData} from '@docusaurus/useGlobalData';
import {useBlogPost} from '@docusaurus/plugin-content-blog/client';
import LinkWithArrow from '@site/src/components/link-arrow';
import {translate} from '@docusaurus/Translate';
import {useLocalizedRoute} from '@site/src/utils/useLocalizedRoute';
import styles from './styles.module.scss';

type RecentBlogsData = {
    count: number;
    posts: {title: string; permalink: string; contentLocale: string}[];
};

export default function RecentBlogs() {
    const localize = useLocalizedRoute();
    const {metadata} = useBlogPost();
    const data = usePluginData('recent-blog-posts') as RecentBlogsData | undefined;
    const currentPath = metadata.permalink.replace(/\/+$/, '');
    const posts = data?.posts
        .filter(post => post.permalink.replace(/\/+$/, '') !== currentPath)
        .slice(0, data.count) ?? [];

    if (!posts.length) return null;

    return (
        <section className={styles.recent} aria-labelledby="recent-blog-posts-title">
            <div className={styles.heading}>
                <h2 id="recent-blog-posts-title">
                    {translate({id: 'blog.recent', message: 'Recent posts'})}
                </h2>
                <LinkWithArrow
                    className={styles.viewAll}
                    to={localize('/blog/').href}
                    text={translate({id: 'blog.viewAll', message: 'View all blogs'})}
                />
            </div>
            <ul className={styles.list}>
                {posts.map(({title, permalink, contentLocale}) => (
                    <li key={permalink}>
                        <Link lang={contentLocale} className={styles.post} to={permalink}>
                            <span>{title}</span>
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}
