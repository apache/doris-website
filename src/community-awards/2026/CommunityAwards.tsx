/*
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements. See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership. The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License. You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied. See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import React, { JSX, useEffect, useRef } from 'react';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import { PageMetadata } from '@docusaurus/theme-common';
import { BrandThemeProvider } from '@site/src/components/brand-theme/BrandThemeProvider';
import { NavbarNext } from '@site/src/components/home-next/NavbarNext';
import { ContentRoutingProvider, useNavigationRoutes } from '@site/src/utils/contentRoute';
import './awards.scss';

// The directory is rendered on the server too. Keeping the markup stable
// preserves the scene, search and dialogs when React updates the navbar.
const content = { __html: require('./page.cjs')() };

export default function CommunityAwards(): JSX.Element {
    const root = useRef<HTMLDivElement>(null);
    const { siteConfig, i18n } = useDocusaurusContext();
    const path = siteConfig.baseUrl + 'community/awards/2026/';
    const routes = useNavigationRoutes();
    // All language choices use the original English event page.
    const event = {
        contentId: 'community-awards-2026',
        navigationRoutes: Object.fromEntries(i18n.locales.map(locale => [locale, path])),
    };
    useEffect(() => {
        if (!root.current) return;
        return require('./index.js').mount(root.current);
    }, []);

    // The event already has interactive mascots. Keep the site header and its
    // theme controls without the floating Slack mascot over the directory.
    return (
        <BrandThemeProvider>
            <PageMetadata
                title="2026 Community Awards"
                description="Meet the developers, speakers, authors and partners who shaped the Apache Doris community in 2026."
                image={siteConfig.url + path + 'assets/trophy.webp'}
            />
            <ContentRoutingProvider value={{ navigationRoutes: [...routes, event] }}>
                <NavbarNext />
            </ContentRoutingProvider>
            <div
                className="awards-2026"
                ref={root}
                lang="en"
                data-awards-url={siteConfig.url + path}
                dangerouslySetInnerHTML={content}
            />
        </BrandThemeProvider>
    );
}
