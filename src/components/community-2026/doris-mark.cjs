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

// The three contours of the Doris symbol in the brand artwork coordinate
// system. Use the same contours for the curved relief and the orbiting mark.
const contours = [
    [
        [48, 67],
        [49, 62],
        [53, 58],
        [58, 56],
        [63, 56],
        [68, 59],
        [77, 68],
        [80, 73],
        [80, 80],
        [77, 85],
        [66, 91],
        [51, 75],
    ],
    [
        [40, 77],
        [41, 75],
        [44, 76],
        [63, 95],
        [63, 98],
        [44, 117],
        [41, 118],
        [40, 116],
    ],
    [
        [50, 119],
        [83, 86],
        [86, 78],
        [100, 92],
        [102, 97],
        [101, 101],
        [98, 105],
        [69, 133],
        [65, 136],
        [59, 137],
        [54, 135],
        [50, 131],
        [48, 126],
    ],
].map(outline => outline.map(([x, y]) => [x - 71, y - 96]));

module.exports = { contours };
