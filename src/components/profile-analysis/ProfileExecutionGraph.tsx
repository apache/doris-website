import { translate } from '@docusaurus/Translate';
import React, { JSX } from 'react';
import { ProfileDag } from './ProfileDag';
import type { ProfileParserWorker } from './profile-analysis.parser-client';
import { useLocalProfileDag } from './use-local-profile-dag';

function createParserWorker(): ProfileParserWorker {
    return new Worker(new URL('./profile-analysis.parser.worker.ts', import.meta.url), {
        type: 'module',
        name: 'doris-profile-parser',
    }) as ProfileParserWorker;
}

export function useProfileExecutionGraph() {
    return useLocalProfileDag(createParserWorker);
}

interface ProfileExecutionGraphProps {
    file: File | null;
    localDag: ReturnType<typeof useProfileExecutionGraph>;
}

export function ProfileExecutionGraph({ file, localDag }: ProfileExecutionGraphProps): JSX.Element {
    const handleVisualize = () => {
        if (file) void localDag.buildGraph(file);
    };

    return (
        <>
            <div className="profile-analysis__panel">
                <p className="profile-analysis__panel-intro">
                    {translate({ id: 'landing.ProfileAnalyzer.007', message: 'Explore operator dependencies and find the slowest operators. Your file stays on your device.' })}
                </p>
                <button
                    className="button button--primary profile-analysis__action-button"
                    type="button"
                    disabled={!file || localDag.isBusy}
                    onClick={handleVisualize}
                >
                    {localDag.isBusy
                        ? translate({ id: 'landing.ProfileAnalyzer.008', message: 'Visualizing…' })
                        : translate({ id: 'landing.ProfileAnalyzer.009', message: 'Visualize Execution' })}
                </button>
            </div>
            <ProfileDag state={localDag.state} dag={localDag.dag} error={localDag.error} />
        </>
    );
}
