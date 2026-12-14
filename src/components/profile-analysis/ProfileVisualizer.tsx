import { translate } from '@docusaurus/Translate';
import React, { JSX, useState } from 'react';
import { ProfileExecutionGraph, useProfileExecutionGraph } from './ProfileExecutionGraph';
import { ProfileUploader } from './ProfileUploader';
import './ProfileAnalysis.scss';

export function ProfileVisualizer(): JSX.Element {
    const [file, setFile] = useState<File | null>(null);
    const localDag = useProfileExecutionGraph();

    const handleFileChange = (nextFile: File | null) => {
        localDag.reset();
        setFile(nextFile);
    };

    return (
        <div className="profile-analysis">
            <header className="profile-analysis__header">
                <h1>{translate({ id: 'landing.ProfileAnalyzer.002', message: 'Apache Doris Profile Analysis' })}</h1>
            </header>

            <ProfileUploader file={file} onFileChange={handleFileChange} />

            <section className="profile-analysis__workspace" aria-labelledby="profile-execution-graph-title">
                <h2 id="profile-execution-graph-title">
                    {translate({ id: 'landing.ProfileVisualizer.graphTitle', message: 'Execution Graph' })}
                </h2>
                <ProfileExecutionGraph file={file} localDag={localDag} />
            </section>
        </div>
    );
}
