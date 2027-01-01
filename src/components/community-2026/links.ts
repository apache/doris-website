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

import siteConfig from '@generated/docusaurus.config';
import i18n from '@generated/i18n';
import { rootBaseUrl } from '@site/src/utils/localizedRoute';
import { routes } from './annual.cjs';

// The annual pages are only published in the site's default locale.
const base = rootBaseUrl(siteConfig.baseUrl, i18n.currentLocale, i18n.defaultLocale);
export const annualLinks = {
    label: 'Doris in 2026',
    awards: base + routes.awards,
    recap: base + routes.recap,
    summit: 'https://apache-doris-summit.org/',
};
