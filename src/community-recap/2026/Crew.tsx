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
import React, { memo } from 'react';
import useBaseUrl from '@docusaurus/useBaseUrl';
import { crewContent } from '../../components/community-2026/crew-markup.cjs';

type Slot = 'year' | 'skyline' | 'first' | 'second' | 'third' | 'lookout' | 'hanging' | 'closing';

// Keep the interactive canvases mounted when the selected topic or month changes.
export const Crew = memo(function Crew({ slot }: { slot: Slot }) {
    const base = useBaseUrl('/community/awards/2026/assets/');
    return <div className="crew" data-crew={slot} dangerouslySetInnerHTML={{ __html: crewContent(slot, base) }} />;
});
