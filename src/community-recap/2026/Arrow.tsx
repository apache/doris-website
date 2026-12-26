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
import React from 'react';

const paths = {
    down: 'M12 3v18m-7-7 7 7 7-7',
    out: 'M5 19L19 5M6 5h13v13',
    right: 'M3 12h18m-7-7 7 7-7 7',
};

export function Arrow({
    to = 'down',
    label = to === 'out' ? 'Opens in a new tab' : undefined,
}: {
    to?: keyof typeof paths;
    label?: string;
}) {
    return (
        <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            role={label && 'img'}
            aria-label={label}
            aria-hidden={!label}
        >
            <path d={paths[to]} />
        </svg>
    );
}
