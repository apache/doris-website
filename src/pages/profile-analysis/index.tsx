import {translate} from '@docusaurus/Translate';
import React, { JSX } from 'react';
import Layout from '@theme/Layout';
import { ProfileVisualizer } from '@site/src/components/profile-analysis/ProfileVisualizer';

export default function ProfileAnalysisPage(): JSX.Element {
    return (
        <Layout
            title={translate({id: "landing.profileanalysis.001", message: "Profile Analysis - Apache Doris"})}
            description={translate({id: "landing.profileanalysis.002", message: "Visualize an Apache Doris Query Profile in your browser to inspect the execution graph and identify slow operators."})}
        >
            <main className="container margin-vert--lg">
                <ProfileVisualizer />
            </main>
        </Layout>
    );
}
