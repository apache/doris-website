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
import siteConfig from '@generated/docusaurus.config';
import { route } from './markup.cjs';
import { AnnualPage } from '@site/src/components/community-2026/AnnualPage';
import './awards.scss';

// The directory is rendered on the server too. Keeping the markup stable
// preserves the scene, search and dialogs when React updates the navbar.
const path = siteConfig.baseUrl + route;
const content = { __html: require('./page.cjs')(path) };

export default function CommunityAwards(): JSX.Element {
    const root = useRef<HTMLDivElement>(null);
    const url = siteConfig.url + path;
    useEffect(() => {
        if (!root.current) return;
        return require('./index.js').mount(root.current);
    }, []);

    return (
        <AnnualPage
            edition="awards"
            description="Meet the developers, speakers, authors and partners who shaped the Apache Doris community in 2026."
            image={url + 'assets/trophy.webp'}
        >
            <div
                className="annual-2026 awards-2026"
                ref={root}
                lang="en"
                data-awards-url={url}
                dangerouslySetInnerHTML={content}
            />
        </AnnualPage>
    );
}
