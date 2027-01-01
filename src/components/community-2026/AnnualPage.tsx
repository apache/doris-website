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

import React, { type ReactNode } from 'react';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import { PageMetadata } from '@docusaurus/theme-common';
import { ColorModeProvider } from '@docusaurus/theme-common/internal';
import Footer from '@theme/Footer';
import { BrandThemeProvider } from '@site/src/components/brand-theme/BrandThemeProvider';
import { NavbarNext } from '@site/src/components/home-next/NavbarNext';
import { ContentRoutingProvider, useNavigationRoutes } from '@site/src/utils/contentRoute';
import { routes as annualRoutes } from './annual.cjs';
import './annual.scss';

type AnnualPageProps = {
    edition: 'awards' | 'recap';
    description: string;
    image?: string;
    children: ReactNode;
};

export function AnnualPage({ edition, description, image, children }: AnnualPageProps) {
    const { siteConfig, i18n } = useDocusaurusContext();
    const routes = useNavigationRoutes();
    const title = `2026 Community ${edition === 'awards' ? 'Awards' : 'Recap'}`;
    // Both campaigns have a single English route across the site's language menu.
    const path = siteConfig.baseUrl + annualRoutes[edition];
    const event = {
        contentId: 'community-' + edition + '-2026',
        navigationRoutes: Object.fromEntries(i18n.locales.map(locale => [locale, path])),
    };

    const skipHref = edition === 'awards' ? '#awards' : '#changes';
    const skipLabel = edition === 'awards' ? 'Skip to awards' : 'Skip to recap';

    return (
        <BrandThemeProvider>
            <PageMetadata title={title} description={description} image={image} />
            <a className="annual-skip" href={skipHref}>
                {skipLabel}
            </a>
            <ContentRoutingProvider value={{ navigationRoutes: [...routes, event] }}>
                <NavbarNext />
            </ContentRoutingProvider>
            {children}
            {/* Supply the footer logo's color mode without mounting a second floating mascot. */}
            <ColorModeProvider>
                <Footer />
            </ColorModeProvider>
        </BrandThemeProvider>
    );
}
