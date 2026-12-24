export type Option = {
    label: string;
    value: string;
    gz?: string;
    asc?: string;
    sha512?: string;
    source?: string;
    Binary?: string;
    Source?: string;
    children?: (Option & { version?: string })[];
    majorVersion?: string;
};

export enum CPUEnum {
    X64 = 'x64 ( avx2 )',
    X64NoAvx2 = 'x64 ( no avx2 )',
    ARM64 = 'ARM64',
}

export enum SuffixEnum {
    GZ = '.tar.gz',
    ASC = '.tar.gz.asc',
    SHA512 = '.tar.gz.sha512',
}

export enum ToolsEnum {
    Kafka = 'Kafka Doris Connector',
    Flink = 'Flink Doris Connector',
    Spark = 'Spark Doris Connector',
    StreamLoader = 'Doris Streamloader',
    Operator = 'Doris Operator',
}

export const TOOL_RELEASE_NOTES: Record<ToolsEnum, string> = {
    [ToolsEnum.Kafka]: '/releases/ecosystem/doris-kafka-connector',
    [ToolsEnum.Flink]: '/releases/ecosystem/doris-flink-connector',
    [ToolsEnum.Spark]: '/releases/ecosystem/doris-spark-connector',
    [ToolsEnum.StreamLoader]: '/releases/ecosystem/doris-streamloader',
    [ToolsEnum.Operator]: '/releases/ecosystem/doris-operator',
};

/**
 * Release branches Apache Doris still maintains.
 *
 * Anything not listed here is archived: it receives no further releases of any
 * kind, security patches included. The ASF security team asked that the
 * download page stop presenting archived releases alongside maintained ones,
 * so this list is the single switch that drives the split. Adding a branch
 * here (and to ALL_VERSIONS) is all it takes to promote it.
 *
 * See community/release-and-verify/release-versioning: the project maintains
 * the two most recent minor branches, labelled Latest and Stable.
 */
export const ACTIVE_CORE_BRANCHES: string[] = ['4.2', '4.1'];

/**
 * Maintained lines per ecosystem tool. An entry is either a major line ('26')
 * or an exact version ('1.0.3') for tools that do not release in lines.
 */
export const ACTIVE_TOOL_LINES: Record<ToolsEnum, string[]> = {
    [ToolsEnum.Kafka]: ['26', '25'],
    [ToolsEnum.Flink]: ['26'],
    [ToolsEnum.Spark]: ['26'],
    [ToolsEnum.StreamLoader]: ['1.0.3'],
    [ToolsEnum.Operator]: ['26'],
};

export function isActiveToolVersion(tool: ToolsEnum, version: string): boolean {
    return (ACTIVE_TOOL_LINES[tool] || []).some(line => version === line || version.split('.')[0] === line);
}

export const ORIGIN = 'https://apache-doris-downloads.oss-accelerate.aliyuncs.com/';
export enum DownloadTypeEnum {
    Binary = 'Binary',
    Source = 'Source',
}
type CoreBuild = {
    label: CPUEnum;
    value: CPUEnum;
    gz: string;
    asc: string;
    sha512: string;
    source: string;
    version: string;
};

// Older archived releases have a source directory but no per-architecture packages.
type CoreRelease = { label: string; value: string } & (
    | { majorVersion: string; items: CoreBuild[]; source?: never }
    | { source: string; items?: never }
);

export type AllVersionOption = {
    label: string;
    value: string;
    children: CoreRelease[];
};

export const ALL_VERSIONS: AllVersionOption[] = [
    {
        label: '4.2',
        value: '4.2',
        children: [
            {
                label: '4.2.0',
                value: '4.2.0',
                majorVersion: '4.2',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-4.2.0-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.2.0-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.2.0-bin-x64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.2/4.2.0/',
                        version: '4.2.0',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-4.2.0-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.2.0-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.2.0-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.2/4.2.0/',
                        version: '4.2.0',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-4.2.0-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.2.0-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.2.0-bin-arm64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.2/4.2.0/',
                        version: '4.2.0',
                    },
                ],
            },
        ],
    },
    {
        label: '4.1',
        value: '4.1',
        children: [
            {
                label: '4.1.6',
                value: '4.1.6',
                majorVersion: '4.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-4.1.6-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.6-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.6-bin-x64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.6/',
                        version: '4.1.6',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-4.1.6-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.6-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.6-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.6/',
                        version: '4.1.6',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-4.1.6-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.6-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.6-bin-arm64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.6/',
                        version: '4.1.6',
                    },
                ],
            },
            {
                label: '4.1.5',
                value: '4.1.5',
                majorVersion: '4.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-4.1.5-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.5-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.5-bin-x64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.5/',
                        version: '4.1.5-rc03',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-4.1.5-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.5-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.5-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.5/',
                        version: '4.1.5-rc03',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-4.1.5-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.5-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.5-bin-arm64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.5/',
                        version: '4.1.5-rc03',
                    },
                ],
            },
            {
                label: '4.1.4.1',
                value: '4.1.4.1',
                majorVersion: '4.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-4.1.4.1-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.4.1-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.4.1-bin-x64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.4.1/',
                        version: '4.1.4.1',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-4.1.4.1-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.4.1-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.4.1-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.4.1/',
                        version: '4.1.4.1',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-4.1.4.1-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.4.1-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.4.1-bin-arm64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.4.1/',
                        version: '4.1.4.1',
                    },
                ],
            },
            {
                label: '4.1.3',
                value: '4.1.3',
                majorVersion: '4.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-4.1.3-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.3-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.3-bin-x64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.3/',
                        version: '4.1.3-rc02',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-4.1.3-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.3-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.3-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.3/',
                        version: '4.1.3-rc02',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-4.1.3-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.3-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.3-bin-arm64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.3/',
                        version: '4.1.3-rc02',
                    },
                ],
            },
            {
                label: '4.1.2',
                value: '4.1.2',
                majorVersion: '4.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-4.1.2-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.2-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.2-bin-x64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.2/',
                        version: '4.1.2',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-4.1.2-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.2-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.2-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.2/',
                        version: '4.1.2',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-4.1.2-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.2-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.2-bin-arm64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.2/',
                        version: '4.1.2',
                    },
                ],
            },
            {
                label: '4.1.1',
                value: '4.1.1',
                majorVersion: '4.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-4.1.1-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.1-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.1-bin-x64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.1/',
                        version: '4.1.1',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-4.1.1-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.1-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.1-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.1/',
                        version: '4.1.1',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-4.1.1-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.1-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.1-bin-arm64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.1/',
                        version: '4.1.1',
                    },
                ],
            },
            {
                label: '4.1.0',
                value: '4.1.0',
                majorVersion: '4.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-4.1.0-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.0-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.0-bin-x64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.0/',
                        version: '4.1.0',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-4.1.0-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.0-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.0-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.0/',
                        version: '4.1.0',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-4.1.0-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.1.0-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.1.0-bin-arm64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.1/4.1.0/',
                        version: '4.1.0',
                    },
                ],
            },
        ],
    },
    {
        label: '4.0',
        value: '4.0',
        children: [
            {
                label: '4.0.8',
                value: '4.0.8',
                majorVersion: '4.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-4.0.8-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.8-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.8-bin-x64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.8/',
                        version: '4.0.8',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-4.0.8-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.8-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.8-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.8/',
                        version: '4.0.8',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-4.0.8-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.8-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.8-bin-arm64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.8/',
                        version: '4.0.8',
                    },
                ],
            },
            {
                label: '4.0.7',
                value: '4.0.7',
                majorVersion: '4.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-4.0.7-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.7-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.7-bin-x64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.7/',
                        version: '4.0.7',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-4.0.7-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.7-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.7-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.7/',
                        version: '4.0.7',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-4.0.7-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.7-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.7-bin-arm64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.7/',
                        version: '4.0.7',
                    },
                ],
            },
            {
                label: '4.0.6',
                value: '4.0.6',
                majorVersion: '4.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-4.0.6-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.6-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.6-bin-x64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.6/',
                        version: '4.0.6',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-4.0.6-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.6-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.6-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.6/',
                        version: '4.0.6',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-4.0.6-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.6-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.6-bin-arm64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.6/',
                        version: '4.0.6',
                    },
                ],
            },
            {
                label: '4.0.5',
                value: '4.0.5',
                majorVersion: '4.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-4.0.5-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.5-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.5-bin-x64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.5/',
                        version: '4.0.5',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-4.0.5-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.5-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.5-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.5/',
                        version: '4.0.5',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-4.0.5-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.5-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.5-bin-arm64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.5/',
                        version: '4.0.5',
                    },
                ],
            },
            {
                label: '4.0.4',
                value: '4.0.4',
                majorVersion: '4.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-4.0.4-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.4-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.4-bin-x64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.4/',
                        version: '4.0.4',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-4.0.4-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.4-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.4-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.4/',
                        version: '4.0.4',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-4.0.4-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.4-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.4-bin-arm64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.4/',
                        version: '4.0.4',
                    },
                ],
            },
            {
                label: '4.0.3',
                value: '4.0.3',
                majorVersion: '4.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-4.0.3-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.3-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.3-bin-x64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.3/',
                        version: '4.0.3-rc03',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-4.0.3-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.3-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.3-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.3/',
                        version: '4.0.3-rc03',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-4.0.3-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.3-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.3-bin-arm64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.3/',
                        version: '4.0.2-rc03',
                    },
                ],
            },
            {
                label: '4.0.2',
                value: '4.0.2',
                majorVersion: '4.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-4.0.2-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.2-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.2-bin-x64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.2/',
                        version: '4.0.2-rc02',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-4.0.2-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.2-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.2-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.2/',
                        version: '4.0.2-rc02',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-4.0.2-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.2-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.2-bin-arm64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.2/',
                        version: '4.0.2-rc02',
                    },
                ],
            },
            {
                label: '4.0.1',
                value: '4.0.1',
                majorVersion: '4.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-4.0.1-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.1-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.1-bin-x64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.1/',
                        version: '4.0.1-rc02',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-4.0.1-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.1-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.1-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.1/',
                        version: '4.0.1-rc02',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-4.0.1-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.1-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.1-bin-arm64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.1/',
                        version: '4.0.1-rc02',
                    },
                ],
            },
            {
                label: '4.0.0',
                value: '4.0.0',
                majorVersion: '4.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-4.0.0-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.0-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.0-bin-x64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.0/',
                        version: '4.0.0-rc02',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-4.0.0-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.0-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.0-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.0/',
                        version: '4.0.0-rc02',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-4.0.0-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-4.0.0-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-4.0.0-bin-arm64.tar.gz.sha512`,
                        source: 'https://dist.apache.org/repos/dist/release/doris/4.0/4.0.0/',
                        version: '4.0.0-rc02',
                    },
                ],
            },
        ],
    },
    {
        label: '3.1',
        value: '3.1',
        children: [
            {
                label: '3.1.4',
                value: '3.1.4',
                majorVersion: '3.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-3.1.4-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.1.4-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.1.4-bin-x64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/3.1/3.1.4/',
                        version: '3.1.4',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-3.1.4-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.1.4-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.1.4-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/3.1/3.1.4/',
                        version: '3.1.4',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-3.1.4-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.1.4-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.1.4-bin-arm64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/3.1/3.1.4/',
                        version: '3.1.4',
                    },
                ],
            },
            {
                label: '3.1.3',
                value: '3.1.3',
                majorVersion: '3.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-3.1.3-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.1.3-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.1.3-bin-x64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/3.1/3.1.3/',
                        version: '3.1.3',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-3.1.3-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.1.3-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.1.3-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/3.1/3.1.3/',
                        version: '3.1.3',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-3.1.3-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.1.3-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.1.3-bin-arm64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/3.1/3.1.3/',
                        version: '3.1.3',
                    },
                ],
            },
            {
                label: '3.1.2',
                value: '3.1.2',
                majorVersion: '3.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-3.1.2-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.1.2-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.1.2-bin-x64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/3.1/3.1.2/',
                        version: '3.1.2',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-3.1.2-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.1.2-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.1.2-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/3.1/3.1.2/',
                        version: '3.1.2',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-3.1.2-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.1.2-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.1.2-bin-arm64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/3.1/3.1.2/',
                        version: '3.1.2',
                    },
                ],
            },
            {
                label: '3.1.1',
                value: '3.1.1',
                majorVersion: '3.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-3.1.1-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.1.1-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.1.1-bin-x64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/3.1/3.1.1/',
                        version: '3.1.1',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-3.1.1-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.1.1-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.1.1-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/3.1/3.1.1/',
                        version: '3.1.1',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-3.1.1-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.1.1-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.1.1-bin-arm64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/3.1/3.1.1/',
                        version: '3.1.1',
                    },
                ],
            },
            {
                label: '3.1.0',
                value: '3.1.0',
                majorVersion: '3.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-3.1.0-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.1.0-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.1.0-bin-x64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/3.1/3.1.0/',
                        version: '3.1.0',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-3.1.0-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.1.0-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.1.0-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/3.1/3.1.0/',
                        version: '3.1.0',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-3.1.0-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.1.0-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.1.0-bin-arm64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/3.1/3.1.0/',
                        version: '3.1.0',
                    },
                ],
            },
        ],
    },
    {
        label: '3.0',
        value: '3.0',
        children: [
            {
                label: '3.0.8',
                value: '3.0.8',
                majorVersion: '3.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-3.0.8-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.8-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.8-bin-x64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/3.0/3.0.8-rc01/',
                        version: '3.0.8-rc01',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-3.0.8-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.8-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.8-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/3.0/3.0.8-rc01/',
                        version: '3.0.8-rc01',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-3.0.8-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.8-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.8-bin-arm64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/3.0/3.0.8-rc01/',
                        version: '3.0.8-rc01',
                    },
                ],
            },
            {
                label: '3.0.7',
                value: '3.0.7',
                majorVersion: '3.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-3.0.7-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.7-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.7-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.7-rc01/',
                        version: '3.0.7-rc01',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-3.0.7-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.7-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.7-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.7-rc01/',
                        version: '3.0.7-rc01',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-3.0.7-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.7-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.7-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.7-rc01/',
                        version: '3.0.7-rc01',
                    },
                ],
            },
            {
                label: '3.0.6',
                value: '3.0.6',
                majorVersion: '3.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-3.0.6.2-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.6.2-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.6.2-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.6.2/',
                        version: '3.0.6.2',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-3.0.6.2-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.6.2-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.6.2-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.6.2/',
                        version: '3.0.6.2',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-3.0.6.2-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.6.2-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.6.2-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.6.2/',
                        version: '3.0.6.2',
                    },
                ],
            },
            {
                label: '3.0.5',
                value: '3.0.5',
                majorVersion: '3.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-3.0.5-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.5-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.5-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.5-rc01/',
                        version: '3.0.5',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-3.0.5-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.5-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.5-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.5-rc01/',
                        version: '3.0.5',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-3.0.5-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.5-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.5-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.5-rc01/',
                        version: '3.0.5',
                    },
                ],
            },
            {
                label: '3.0.4',
                value: '3.0.4',
                majorVersion: '3.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-3.0.4-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.4-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.4-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.4-rc02/',
                        version: '3.0.4',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-3.0.4-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.4-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.4-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.4-rc02/',
                        version: '3.0.4',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-3.0.4-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.4-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.4-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.4-rc02/',
                        version: '3.0.4',
                    },
                ],
            },
            {
                label: '3.0.3',
                value: '3.0.3',
                majorVersion: '3.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-3.0.3-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.3-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.3-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.3-rc04/',
                        version: '3.0.3',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-3.0.3-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.3-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.3-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.3-rc04/',
                        version: '3.0.3',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-3.0.3-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.3-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.3-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.3-rc04/',
                        version: '3.0.3',
                    },
                ],
            },
            {
                label: '3.0.2',
                value: '3.0.2',
                majorVersion: '3.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-3.0.2-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.2-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.2-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.2-rc03/',
                        version: '3.0.2',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-3.0.2-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.2-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.2-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.2-rc03/',
                        version: '3.0.2',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-3.0.2-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.2-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.2-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.2-rc03/',
                        version: '3.0.2',
                    },
                ],
            },
            {
                label: '3.0.1',
                value: '3.0.1',
                majorVersion: '3.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-3.0.1-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.1-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.1-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.1-rc04/',
                        version: '3.0.1',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-3.0.1-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.1-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.1-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.1-rc04/',
                        version: '3.0.1',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-3.0.1-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.1-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.1-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.1-rc04/',
                        version: '3.0.1',
                    },
                ],
            },
            {
                label: '3.0.0',
                value: '3.0.0',
                majorVersion: '3.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-3.0.0-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.0-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.0-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.0-rc11/',
                        version: '3.0.0',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-3.0.0-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-3.0.0-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-3.0.0-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/3.0/3.0.0-rc11/',
                        version: '3.0.0',
                    },
                ],
            },
        ],
    },
    {
        label: '2.1',
        value: '2.1',
        children: [
            {
                label: '2.1.11',
                value: '2.1.11',
                majorVersion: '2.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.1.11-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.11-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.11-bin-x64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.11/',
                        version: '2.1.11-rc01',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.1.11-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.11-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.11-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.11/',
                        version: '2.1.11-rc01',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.1.11-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.11-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.11-bin-arm64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.11/',
                        version: '2.1.11-rc01',
                    },
                ],
            },
            {
                label: '2.1.10',
                value: '2.1.10',
                majorVersion: '2.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.1.10-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.10-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.10-bin-x64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.10/',
                        version: '2.1.10-rc01',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.1.10-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.10-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.10-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.10/',
                        version: '2.1.10-rc01',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.1.10-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.10-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.10-bin-arm64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.10/',
                        version: '2.1.10-rc01',
                    },
                ],
            },
            {
                label: '2.1.9',
                value: '2.1.9',
                majorVersion: '2.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.1.9-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.9-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.9-bin-x64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.9/',
                        version: '2.1.9-rc02',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.1.9-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.9-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.9-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.9/',
                        version: '2.1.9-rc02',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.1.9-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.9-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.9-bin-arm64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.9/',
                        version: '2.1.9-rc02',
                    },
                ],
            },
            {
                label: '2.1.8',
                value: '2.1.8',
                majorVersion: '2.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.1.8.1-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.8.1-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.8.1-bin-x64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.8.1/',
                        version: '2.1.8.1',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.1.8.1-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.8.1-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.8.1-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.8.1/',
                        version: '2.1.8.1',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.1.8.1-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.8.1-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.8.1-bin-arm64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.8.1/',
                        version: '2.1.8.1',
                    },
                ],
            },
            {
                label: '2.1.7',
                value: '2.1.7',
                majorVersion: '2.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.1.7-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.7-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.7-bin-x64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.7/',
                        version: '2.1.7-rc03',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.1.7-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.7-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.7-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.7/',
                        version: '2.1.7-rc03',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.1.7-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.7-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.7-bin-arm64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.7/',
                        version: '2.1.7-rc03',
                    },
                ],
            },
            {
                label: '2.1.6',
                value: '2.1.6',
                majorVersion: '2.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.1.6-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.6-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.6-bin-x64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.6/',
                        version: '2.1.6-rc04',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.1.6-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.6-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.6-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.6/',
                        version: '2.1.6-rc04',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.1.6-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.6-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.6-bin-arm64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.6/',
                        version: '2.1.6-rc04',
                    },
                ],
            },
            {
                label: '2.1.5',
                value: '2.1.5',
                majorVersion: '2.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.1.5-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.5-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.5-bin-x64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.5/',
                        version: '2.1.5',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.1.5-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.5-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.5-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.5/',
                        version: '2.1.5',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.1.5-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.5-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.5-bin-arm64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.5/',
                        version: '2.1.5',
                    },
                ],
            },
            {
                label: '2.1.4',
                value: '2.1.4',
                majorVersion: '2.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.1.4-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.4-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.4-bin-x64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.4/',
                        version: '2.1.4',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.1.4-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.4-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.4-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.4/',
                        version: '2.1.4',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.1.4-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.4-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.4-bin-arm64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.4/',
                        version: '2.1.4',
                    },
                ],
            },
            {
                label: '2.1.3',
                value: '2.1.3',
                majorVersion: '2.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.1.3-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.3-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.3-bin-x64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.3/',
                        version: '2.1.3-rc09',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.1.3-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.3-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.3-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.3/',
                        version: '2.1.3-rc09',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.1.3-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.3-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.3-bin-arm64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.3/',
                        version: '2.1.3-rc09',
                    },
                ],
            },
            {
                label: '2.1.2',
                value: '2.1.2',
                majorVersion: '2.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.1.2-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.2-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.2-bin-x64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.2/',
                        version: '2.1.2-rc04',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.1.2-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.2-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.2-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.2/',
                        version: '2.1.2-rc04',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.1.2-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.2-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.2-bin-arm64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.2/',
                        version: '2.1.2-rc04',
                    },
                ],
            },
            {
                label: '2.1.1',
                value: '2.1.1',
                majorVersion: '2.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.1.1-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.1-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.1-bin-x64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.1/',
                        version: '2.1.1-rc05',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.1.1-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.1-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.1-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.1/',
                        version: '2.1.1-rc05',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.1.1-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.1-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.1-bin-arm64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.1/',
                        version: '2.1.1-rc05',
                    },
                ],
            },
            {
                label: '2.1.0',
                value: '2.1.0',
                majorVersion: '2.1',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.1.0-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.0-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.0-bin-x64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.0/',
                        version: '2.1.0',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.1.0-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.0-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.0-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.0/',
                        version: '2.1.0',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.1.0-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.1.0-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.1.0-bin-arm64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.1/2.1.0/',
                        version: '2.1.0',
                    },
                ],
            },
        ],
    },
    {
        label: '2.0',
        value: '2.0',
        children: [
            {
                label: '2.0.15',
                value: '2.0.15',
                majorVersion: '2.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.0.15.1-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.15.1-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.15.1-bin-x64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.0/2.0/2.0.15.1/',
                        version: '2.0.15.1',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.0.15.1-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.15.1-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.15.1-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.0/2.0/2.0.15.1/',
                        version: '2.0.15.1',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.0.15.1-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.15.1-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.15.1-bin-arm64.tar.gz.sha512`,
                        source: 'https://downloads.apache.org/doris/2.0/2.0.15.1/',
                        version: '2.0.15.1',
                    },
                ],
            },
            {
                label: '2.0.14',
                value: '2.0.14',
                majorVersion: '2.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.0.14-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.14-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.14-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.14/',
                        version: '2.0.14',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.0.14-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.14-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.14-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.14/',
                        version: '2.0.14',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.0.14-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.14-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.14-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.14/',
                        version: '2.0.14',
                    },
                ],
            },
            {
                label: '2.0.13',
                value: '2.0.13',
                majorVersion: '2.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.0.13-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.13-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.13-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.13/',
                        version: '2.0.13',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.0.13-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.13-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.13-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.13/',
                        version: '2.0.13',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.0.13-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.13-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.13-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.13/',
                        version: '2.0.13',
                    },
                ],
            },
            {
                label: '2.0.12',
                value: '2.0.12',
                majorVersion: '2.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.0.12-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.12-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.12-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.12/',
                        version: '2.0.12',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.0.12-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.12-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.12-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.12/',
                        version: '2.0.12',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.0.12-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.12-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.12-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.12/',
                        version: '2.0.12',
                    },
                ],
            },
            {
                label: '2.0.11',
                value: '2.0.11',
                majorVersion: '2.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.0.11-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.11-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.11-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.11/',
                        version: '2.0.11',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.0.11-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.11-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.11-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.11/',
                        version: '2.0.11',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.0.11-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.11-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.11-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.11/',
                        version: '2.0.11',
                    },
                ],
            },
            {
                label: '2.0.10',
                value: '2.0.10',
                majorVersion: '2.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.0.10-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.10-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.10-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.10/',
                        version: '2.0.10',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.0.10-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.10-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.10-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.10/',
                        version: '2.0.10',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.0.10-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.10-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.10-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.10/',
                        version: '2.0.10',
                    },
                ],
            },
            {
                label: '2.0.9',
                value: '2.0.9',
                majorVersion: '2.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.0.9-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.9-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.9-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.9/',
                        version: '2.0.9',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.0.9-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.9-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.9-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.9/',
                        version: '2.0.9',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.0.9-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.9-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.9-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.9/',
                        version: '2.0.9',
                    },
                ],
            },
            {
                label: '2.0.8',
                value: '2.0.8',
                majorVersion: '2.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.0.8-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.8-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.8-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.8/',
                        version: '2.0.8',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.0.8-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.8-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.8-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.8/',
                        version: '2.0.8',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.0.8-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.8-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.8-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.8/',
                        version: '2.0.8',
                    },
                ],
            },
            {
                label: '2.0.7',
                value: '2.0.7',
                majorVersion: '2.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.0.7-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.7-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.7-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.7/',
                        version: '2.0.7',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.0.7-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.7-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.7-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.7/',
                        version: '2.0.7',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.0.7-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.7-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.7-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.7/',
                        version: '2.0.7',
                    },
                ],
            },
            {
                label: '2.0.6',
                value: '2.0.6',
                majorVersion: '2.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.0.6-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.6-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.6-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.6/',
                        version: '2.0.6',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.0.6-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.6-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.6-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.6/',
                        version: '2.0.6',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.0.6-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.6-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.6-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.6/',
                        version: '2.0.6',
                    },
                ],
            },
            {
                label: '2.0.5',
                value: '2.0.5',
                majorVersion: '2.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.0.5-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.5-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.5-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.5/',
                        version: '2.0.5',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.0.5-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.5-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.5-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.5/',
                        version: '2.0.5',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.0.5-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.5-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.5-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.5/',
                        version: '2.0.5',
                    },
                ],
            },
            {
                label: '2.0.4',
                value: '2.0.4',
                majorVersion: '2.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.0.4-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.4-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.4-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.4/',
                        version: '2.0.4',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.0.4-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.4-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.4-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.4/',
                        version: '2.0.4',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.0.4-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.4-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.4-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.4/',
                        version: '2.0.4',
                    },
                ],
            },
            {
                label: '2.0.2',
                value: '2.0.2',
                majorVersion: '2.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.0.2.1-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.2.1-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.2.1-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.2.1/',
                        version: '2.0.2.1',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.0.2.1-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.2.1-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.2.1-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.2.1/',
                        version: '2.0.2.1',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.0.2.1-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.2.1-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.2.1-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.2.1/',
                        version: '2.0.2.1',
                    },
                ],
            },
            {
                label: '2.0.1',
                value: '2.0.1',
                majorVersion: '2.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.0.1.1-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.1.1-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.1.1-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.1.1/',
                        version: '2.0.1.1',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.0.1.1-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.1.1-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.1.1-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.1.1/',
                        version: '2.0.1.1',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.0.1.1-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.1.1-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.1.1-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.1.1/',
                        version: '2.0.1.1',
                    },
                ],
            },
            {
                label: '2.0.0',
                value: '2.0.0',
                majorVersion: '2.0',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-2.0.0-bin-x64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.0-bin-x64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.0-bin-x64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.0/',
                        version: '2.0.0',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-2.0.0-bin-x64-noavx2.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.0-bin-x64-noavx2.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.0-bin-x64-noavx2.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.0/',
                        version: '2.0.0',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-2.0.0-bin-arm64.tar.gz`,
                        asc: `${ORIGIN}apache-doris-2.0.0-bin-arm64.tar.gz.asc`,
                        sha512: `${ORIGIN}apache-doris-2.0.0-bin-arm64.tar.gz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/2.0/2.0.0/',
                        version: '2.0.0',
                    },
                ],
            },
        ],
    },
    {
        label: '1.2',
        value: '1.2',
        children: [
            {
                label: '1.2.8',
                value: '1.2.8',
                majorVersion: '1.2',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-1.2.8-bin-x64.tar.xz`,
                        asc: `${ORIGIN}apache-doris-1.2.8-bin-x64.tar.xz.asc`,
                        sha512: `${ORIGIN}apache-doris-1.2.8-bin-x64.tar.xz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/1.2/1.2.8-rc01/',
                        version: '1.2.8',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-1.2.8-bin-x64-noavx2.tar.xz`,
                        asc: `${ORIGIN}apache-doris-1.2.8-bin-x64-noavx2.tar.xz.asc`,
                        sha512: `${ORIGIN}apache-doris-1.2.8-bin-x64-noavx2.tar.xz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/1.2/1.2.8-rc01/',
                        version: '1.2.8',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-1.2.8-bin-arm64.tar.xz`,
                        asc: `${ORIGIN}apache-doris-1.2.8-bin-arm64.tar.xz.asc`,
                        sha512: `${ORIGIN}apache-doris-1.2.8-bin-arm64.tar.xz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/1.2/1.2.8-rc01/',
                        version: '1.2.8',
                    },
                ],
            },
            {
                label: '1.2.7',
                value: '1.2.7',
                majorVersion: '1.2',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-1.2.7.1-bin-x64.tar.xz`,
                        asc: `${ORIGIN}apache-doris-1.2.7.1-bin-x64.tar.xz.asc`,
                        sha512: `${ORIGIN}apache-doris-1.2.7.1-bin-x64.tar.xz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/1.2/1.2.7.1/',
                        version: '1.2.7.1',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-1.2.7.1-bin-x64-noavx2.tar.xz`,
                        asc: `${ORIGIN}apache-doris-1.2.7.1-bin-x64-noavx2.tar.xz.asc`,
                        sha512: `${ORIGIN}apache-doris-1.2.7.1-bin-x64-noavx2.tar.xz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/1.2/1.2.7.1/',
                        version: '1.2.7.1',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-1.2.7.1-bin-arm64.tar.xz`,
                        asc: `${ORIGIN}apache-doris-1.2.7.1-bin-arm64.tar.xz.asc`,
                        sha512: `${ORIGIN}apache-doris-1.2.7.1-bin-arm64.tar.xz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/1.2/1.2.7.1/',
                        version: '1.2.7.1',
                    },
                ],
            },
            {
                label: '1.2.6',
                value: '1.2.6',
                majorVersion: '1.2',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-1.2.6-bin-x64.tar.xz`,
                        asc: `${ORIGIN}apache-doris-1.2.6-bin-x64.tar.xz.asc`,
                        sha512: `${ORIGIN}apache-doris-1.2.6-bin-x64.tar.xz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/1.2/1.2.6-rc03/',
                        version: '1.2.6',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-1.2.6-bin-x64-noavx2.tar.xz`,
                        asc: `${ORIGIN}apache-doris-1.2.6-bin-x64-noavx2.tar.xz.asc`,
                        sha512: `${ORIGIN}apache-doris-1.2.6-bin-x64-noavx2.tar.xz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/1.2/1.2.6-rc03/',
                        version: '1.2.6',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-1.2.6-bin-arm64.tar.xz`,
                        asc: `${ORIGIN}apache-doris-1.2.6-bin-arm64.tar.xz.asc`,
                        sha512: `${ORIGIN}apache-doris-1.2.6-bin-arm64.tar.xz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/1.2/1.2.6-rc03/',
                        version: '1.2.6',
                    },
                ],
            },
            {
                label: '1.2.5',
                value: '1.2.5',
                majorVersion: '1.2',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-1.2.5-bin-x86_64.tar.xz`,
                        asc: `${ORIGIN}apache-doris-1.2.5-bin-x86_64.tar.xz.asc`,
                        sha512: `${ORIGIN}apache-doris-1.2.5-bin-x86_64.tar.xz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/1.2/1.2.5-rc01/',
                        version: '1.2.5',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-1.2.5-bin-x86_64-noavx2.tar.xz`,
                        asc: `${ORIGIN}apache-doris-1.2.5-bin-x86_64-noavx2.tar.xz.asc`,
                        sha512: `${ORIGIN}apache-doris-1.2.5-bin-x86_64-noavx2.tar.xz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/1.2/1.2.5-rc01/',
                        version: '1.2.5',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-1.2.5-bin-aarch64.tar.xz`,
                        asc: `${ORIGIN}apache-doris-1.2.5-bin-aarch64.tar.xz.asc`,
                        sha512: `${ORIGIN}apache-doris-1.2.5-bin-aarch64.tar.xz.sha512`,
                        source: 'https://archive.apache.org/dist/doris/1.2/1.2.5-rc01/',
                        version: '1.2.5',
                    },
                ],
            },
            {
                label: '1.2.4',
                value: '1.2.4',
                majorVersion: '1.2',
                items: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-1.2.4.1-bin-x86_64.tar.xz`,
                        asc: 'https://archive.apache.org/dist/doris/1.2/1.2.4.1-rc01/',
                        sha512: 'https://archive.apache.org/dist/doris/1.2/1.2.4.1-rc01/',
                        source: 'https://archive.apache.org/dist/doris/1.2/1.2.4.1-rc01/',
                        version: '1.2.4',
                    },
                    {
                        label: CPUEnum.X64NoAvx2,
                        value: CPUEnum.X64NoAvx2,
                        gz: `${ORIGIN}apache-doris-1.2.5-bin-x86_64-noavx2.tar.xz`,
                        asc: 'https://archive.apache.org/dist/doris/1.2/1.2.4.1-rc01/',
                        sha512: 'https://archive.apache.org/dist/doris/1.2/1.2.4.1-rc01/',
                        source: 'https://archive.apache.org/dist/doris/1.2/1.2.4.1-rc01/',
                        version: '1.2.4',
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-1.2.5-bin-aarch64.tar.xz`,
                        asc: 'https://archive.apache.org/dist/doris/1.2/1.2.4.1-rc01/',
                        sha512: 'https://archive.apache.org/dist/doris/1.2/1.2.4.1-rc01/',
                        source: 'https://archive.apache.org/dist/doris/1.2/1.2.4.1-rc01/',
                        version: '1.2.4',
                    },
                ],
            },
            {
                label: '1.2.3',
                value: '1.2.3',
                source: 'https://archive.apache.org/dist/doris/1.2/1.2.3-rc02/',
            },
            {
                label: '1.2.2',
                value: '1.2.2',
                source: 'https://archive.apache.org/dist/doris/1.2/1.2.2-rc01/',
            },
            {
                label: '1.2.1',
                value: '1.2.1',
                source: 'https://archive.apache.org/dist/doris/1.2/1.2.1-rc01/',
            },
        ],
    },
    {
        label: '1.1',
        value: '1.1',
        children: [
            {
                label: '1.1.5',
                value: '1.1.5',
                source: 'https://archive.apache.org/dist/doris/1.1/1.1.5-rc02/',
            },
            {
                label: '1.1.4',
                value: '1.1.4',
                source: 'https://archive.apache.org/dist/doris/1.1/1.1.4-rc01/',
            },
            {
                label: '1.1.3',
                value: '1.1.3',
                source: 'https://archive.apache.org/dist/doris/1.1/1.1.3-rc02/',
            },
            {
                label: '1.1.2',
                value: '1.1.2',
                source: 'https://archive.apache.org/dist/doris/1.1/1.1.2-rc05/',
            },
            {
                label: '1.1.1',
                value: '1.1.1',
                source: 'https://archive.apache.org/dist/doris/1.1/1.1.1-rc03/',
            },
            {
                label: '1.1.0',
                value: '1.1.0',
                source: 'https://archive.apache.org/dist/doris/1.1/1.1.0-rc05/',
            },
        ],
    },
    {
        label: '0.x',
        value: '0.x',
        children: [
            {
                label: '0.15.0',
                value: '0.15.0',
                source: 'https://archive.apache.org/dist/doris/0.15.0-incubating/',
            },
            {
                label: '0.14.0',
                value: '0.14.0',
                source: 'https://archive.apache.org/dist/doris/0.14.0-incubating/',
            },
            {
                label: '0.13.0',
                value: '0.13.0',
                source: 'https://archive.apache.org/dist/doris/0.13.0-incubating/',
            },
        ],
    },
];

export const OLD_VERSIONS: Option[] = [
    {
        label: '1.2',
        value: '1.2',
        children: [
            {
                label: '1.2.3',
                value: '1.2.3',
                source: 'https://archive.apache.org/dist/doris/1.2/1.2.3-rc02/',
            },
            {
                label: '1.2.2',
                value: '1.2.2',
                source: 'https://archive.apache.org/dist/doris/1.2/1.2.2-rc01/',
            },
            {
                label: '1.2.1',
                value: '1.2.1',
                source: 'https://archive.apache.org/dist/doris/1.2/1.2.1-rc01/',
            },
        ],
    },
    {
        label: '1.1',
        value: '1.1',
        children: [
            {
                label: '1.1.5',
                value: '1.1.5',
                source: 'https://archive.apache.org/dist/doris/1.1/1.1.5-rc02/',
            },
            {
                label: '1.1.4',
                value: '1.1.4',
                source: 'https://archive.apache.org/dist/doris/1.1/1.1.4-rc01/',
            },
            {
                label: '1.1.3',
                value: '1.1.3',
                source: 'https://archive.apache.org/dist/doris/1.1/1.1.3-rc02/',
            },
            {
                label: '1.1.2',
                value: '1.1.2',
                source: 'https://archive.apache.org/dist/doris/1.1/1.1.2-rc05/',
            },
            {
                label: '1.1.1',
                value: '1.1.1',
                source: 'https://archive.apache.org/dist/doris/1.1/1.1.1-rc03/',
            },
            {
                label: '1.1.0',
                value: '1.1.0',
                source: 'https://archive.apache.org/dist/doris/1.1/1.1.0-rc05/',
            },
        ],
    },
    {
        label: '0.x',
        value: '0.x',
        children: [
            {
                label: '0.15.0',
                value: '0.15.0',
                source: 'https://archive.apache.org/dist/doris/0.15.0-incubating/',
            },
            {
                label: '0.14.0',
                value: '0.14.0',
                source: 'https://archive.apache.org/dist/doris/0.14.0-incubating/',
            },
            {
                label: '0.13.0',
                value: '0.13.0',
                source: 'https://archive.apache.org/dist/doris/0.13.0-incubating/',
            },
        ],
    },
];

const FLINK_SAME_SOURCE_162 =
    'https://downloads.apache.org/doris/flink-connector/1.6.2/apache-doris-flink-connector-1.6.2-src.tar.gz';
const FLINK_SAME_SOURCE_152 =
    'https://downloads.apache.org/doris/flink-connector/1.5.2/apache-doris-flink-connector-1.5.2-src.tar.gz';
const FLINK_SAME_SOURCE_140 =
    'https://downloads.apache.org/doris/flink-connector/1.4.0/apache-doris-flink-connector-1.4.0-src.tar.gz';

const FLINK_SAME_SOURCE_2401 =
    'https://downloads.apache.org/doris/flink-connector/24.0.1/apache-doris-flink-connector-24.0.1-src.tar.gz';

const FLINK_SAME_SOURCE_2510 =
    'https://downloads.apache.org/doris/flink-connector/25.1.0/apache-doris-flink-connector-25.1.0-src.tgz';

const FLINK_SAME_SOURCE_2600 =
    'https://downloads.apache.org/doris/flink-connector/26.0.0/apache-doris-flink-connector-26.0.0-src.tgz';

const FLINK_SAME_SOURCE_2611 =
    'https://downloads.apache.org/doris/flink-connector/26.1.1/apache-doris-flink-connector-26.1.1-src.tgz';

const FLINK_SAME_SOURCE_2620 =
    'https://downloads.apache.org/doris/flink-connector/26.2.0/apache-doris-flink-connector-26.2.0-src.tgz';

const FLINK_SAME_SOURCE_2630 =
    'https://downloads.apache.org/doris/flink-connector/26.3.0/apache-doris-flink-connector-26.3.0-src.tgz';

const FLINK_SAME_SOURCE_2641 =
    'https://downloads.apache.org/doris/flink-connector/26.4.1/apache-doris-flink-connector-26.4.1-src.tgz';

const SPARK_SAME_SOURCE_132 =
    'https://downloads.apache.org/doris/spark-connector/1.3.2/apache-doris-spark-connector-1.3.2-src.tar.gz';
const SPARK_SAME_SOURCE_120 =
    'https://downloads.apache.org/doris/spark-connector/1.2.0/apache-doris-spark-connector-1.2.0-src.tar.gz';

const SPARK_SAME_SOURCE_2520 =
    'https://downloads.apache.org/doris/spark-connector/25.2.0/apache-doris-spark-connector-25.2.0-src.tgz';

const SPARK_SAME_SOURCE_2600 =
    'https://downloads.apache.org/doris/spark-connector/26.0.0/apache-doris-spark-connector-26.0.0-src.tgz';

const SPARK_SAME_SOURCE_2610 =
    'https://downloads.apache.org/doris/spark-connector/26.1.0/apache-doris-spark-connector-26.1.0-src.tgz';

const DORIS_OPERATOR_SOURCE_VERSIONS = [
    '26.0.1',
    '26.0.0',
    '25.8.0',
    '25.7.0',
    '25.6.0',
    '25.5.3',
    '25.5.2',
    '25.5.1',
    '25.5.0',
    '25.4.0',
    '25.3.0',
    '25.2.1',
    '25.2.0',
    '25.1.0',
    '24.2.0',
    '24.1.0',
    '24.0.0',
];

const DORIS_OPERATOR_BINARY_VERSIONS = [
    '26.0.1',
    '26.0.0',
    '25.8.0',
    '25.7.0',
    '25.6.0',
    '25.5.3',
    '25.5.2',
    '25.5.1',
    '25.5.0',
    '25.4.0',
    '25.3.0',
    '25.2.1',
    '25.2.0',
    '25.1.0',
    '24.2.0',
];

const DORIS_OPERATOR_VERSIONS = DORIS_OPERATOR_SOURCE_VERSIONS.map(version => {
    const source = `https://downloads.apache.org/doris/doris-operator/${version}/apache-doris-operator-${version}-src.tar.gz`;

    return {
        label: version,
        value: version,
        gz: source,
        Source: source,
        asc: `${source}.asc`,
        sha512: `${source}.sha512`,
        ...(DORIS_OPERATOR_BINARY_VERSIONS.includes(version)
            ? { Binary: `docker pull apache/doris:operator-${version}` }
            : {}),
    };
});

export const TOOL_VERSIONS = [
    {
        label: ToolsEnum.Kafka,
        value: ToolsEnum.Kafka,
        children: [
            {
                label: '26.1.0',
                value: '26.1.0',
                gz: 'https://downloads.apache.org/doris/kafka-connector/26.1.0/apache-doris-kafka-connector-26.1.0-src.tgz',
                Source: 'https://downloads.apache.org/doris/kafka-connector/26.1.0/apache-doris-kafka-connector-26.1.0-src.tgz',
                Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/doris-kafka-connector/26.1.0/doris-kafka-connector-26.1.0.jar',
            },
            {
                label: '26.0.0',
                value: '26.0.0',
                gz: 'https://downloads.apache.org/doris/kafka-connector/26.0.0/apache-doris-kafka-connector-26.0.0-src.tgz',
                Source: 'https://downloads.apache.org/doris/kafka-connector/26.0.0/apache-doris-kafka-connector-26.0.0-src.tgz',
                Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/doris-kafka-connector/26.0.0/doris-kafka-connector-26.0.0.jar',
            },
            {
                label: '25.0.0',
                value: '25.0.0',
                gz: 'https://downloads.apache.org/doris/kafka-connector/25.0.0/apache-doris-kafka-connector-25.0.0-src.tgz',
                Source: 'https://downloads.apache.org/doris/kafka-connector/25.0.0/apache-doris-kafka-connector-25.0.0-src.tgz',
                Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/doris-kafka-connector/25.0.0/doris-kafka-connector-25.0.0.jar',
            },
            {
                label: '1.1.0',
                value: '1.1.0',
                gz: 'https://downloads.apache.org/doris/kafka-connector/1.1.0-rc01/apache-doris-kafka-connector-1.1.0-src.tar.gz',
                Source: 'https://downloads.apache.org/doris/kafka-connector/1.1.0-rc01/apache-doris-kafka-connector-1.1.0-src.tar.gz',
                Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/doris-kafka-connector/1.1.0/doris-kafka-connector-1.1.0.jar',
            },
            {
                label: '1.0.0',
                value: '1.0.0',
                gz: 'https://downloads.apache.org/doris/kafka-connector/1.0.0-rc01/apache-doris-kafka-connector-1.0.0-src.tar.gz',
                Source: 'https://downloads.apache.org/doris/kafka-connector/1.0.0-rc01/apache-doris-kafka-connector-1.0.0-src.tar.gz',
                Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/doris-kafka-connector/1.0.0/doris-kafka-connector-1.0.0.jar',
            },
        ],
    },
    {
        label: ToolsEnum.Flink,
        value: ToolsEnum.Flink,
        children: [
            {
                label: '26.4.1',
                value: '26.4.1',
                children: [
                    {
                        value: '2.3',
                        label: 'For Flink 2.3',
                        gz: FLINK_SAME_SOURCE_2641,
                        Source: FLINK_SAME_SOURCE_2641,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-2.3/26.4.1/flink-doris-connector-2.3-26.4.1.jar',
                    },
                    {
                        value: '2.2',
                        label: 'For Flink 2.2',
                        gz: FLINK_SAME_SOURCE_2641,
                        Source: FLINK_SAME_SOURCE_2641,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-2.2/26.4.1/flink-doris-connector-2.2-26.4.1.jar',
                    },
                    {
                        value: '2.1',
                        label: 'For Flink 2.1',
                        gz: FLINK_SAME_SOURCE_2641,
                        Source: FLINK_SAME_SOURCE_2641,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-2.1/26.4.1/flink-doris-connector-2.1-26.4.1.jar',
                    },
                    {
                        value: '2.0',
                        label: 'For Flink 2.0',
                        gz: FLINK_SAME_SOURCE_2641,
                        Source: FLINK_SAME_SOURCE_2641,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-2.0/26.4.1/flink-doris-connector-2.0-26.4.1.jar',
                    },
                    {
                        value: '1.20',
                        label: 'For Flink 1.20',
                        gz: FLINK_SAME_SOURCE_2641,
                        Source: FLINK_SAME_SOURCE_2641,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.20/26.4.1/flink-doris-connector-1.20-26.4.1.jar',
                    },
                    {
                        value: '1.19',
                        label: 'For Flink 1.19',
                        gz: FLINK_SAME_SOURCE_2641,
                        Source: FLINK_SAME_SOURCE_2641,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.19/26.4.1/flink-doris-connector-1.19-26.4.1.jar',
                    },
                    {
                        value: '1.18',
                        label: 'For Flink 1.18',
                        gz: FLINK_SAME_SOURCE_2641,
                        Source: FLINK_SAME_SOURCE_2641,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.18/26.4.1/flink-doris-connector-1.18-26.4.1.jar',
                    },
                    {
                        value: '1.17',
                        label: 'For Flink 1.17',
                        gz: FLINK_SAME_SOURCE_2641,
                        Source: FLINK_SAME_SOURCE_2641,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.17/26.4.1/flink-doris-connector-1.17-26.4.1.jar',
                    },
                    {
                        value: '1.16',
                        label: 'For Flink 1.16',
                        gz: FLINK_SAME_SOURCE_2641,
                        Source: FLINK_SAME_SOURCE_2641,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.16/26.4.1/flink-doris-connector-1.16-26.4.1.jar',
                    },
                    {
                        value: '1.15',
                        label: 'For Flink 1.15',
                        gz: FLINK_SAME_SOURCE_2641,
                        Source: FLINK_SAME_SOURCE_2641,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.15/26.4.1/flink-doris-connector-1.15-26.4.1.jar',
                    },
                ],
            },
            {
                label: '26.3.0',
                value: '26.3.0',
                children: [
                    {
                        value: '2.3',
                        label: 'For Flink 2.3',
                        gz: FLINK_SAME_SOURCE_2630,
                        Source: FLINK_SAME_SOURCE_2630,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-2.3/26.3.0/flink-doris-connector-2.3-26.3.0.jar',
                    },
                    {
                        value: '2.2',
                        label: 'For Flink 2.2',
                        gz: FLINK_SAME_SOURCE_2630,
                        Source: FLINK_SAME_SOURCE_2630,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-2.2/26.3.0/flink-doris-connector-2.2-26.3.0.jar',
                    },
                    {
                        value: '2.1',
                        label: 'For Flink 2.1',
                        gz: FLINK_SAME_SOURCE_2630,
                        Source: FLINK_SAME_SOURCE_2630,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-2.1/26.3.0/flink-doris-connector-2.1-26.3.0.jar',
                    },
                    {
                        value: '2.0',
                        label: 'For Flink 2.0',
                        gz: FLINK_SAME_SOURCE_2630,
                        Source: FLINK_SAME_SOURCE_2630,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-2.0/26.3.0/flink-doris-connector-2.0-26.3.0.jar',
                    },
                    {
                        value: '1.20',
                        label: 'For Flink 1.20',
                        gz: FLINK_SAME_SOURCE_2630,
                        Source: FLINK_SAME_SOURCE_2630,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.20/26.3.0/flink-doris-connector-1.20-26.3.0.jar',
                    },
                    {
                        value: '1.19',
                        label: 'For Flink 1.19',
                        gz: FLINK_SAME_SOURCE_2630,
                        Source: FLINK_SAME_SOURCE_2630,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.19/26.3.0/flink-doris-connector-1.19-26.3.0.jar',
                    },
                    {
                        value: '1.18',
                        label: 'For Flink 1.18',
                        gz: FLINK_SAME_SOURCE_2630,
                        Source: FLINK_SAME_SOURCE_2630,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.18/26.3.0/flink-doris-connector-1.18-26.3.0.jar',
                    },
                    {
                        value: '1.17',
                        label: 'For Flink 1.17',
                        gz: FLINK_SAME_SOURCE_2630,
                        Source: FLINK_SAME_SOURCE_2630,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.17/26.3.0/flink-doris-connector-1.17-26.3.0.jar',
                    },
                    {
                        value: '1.16',
                        label: 'For Flink 1.16',
                        gz: FLINK_SAME_SOURCE_2630,
                        Source: FLINK_SAME_SOURCE_2630,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.16/26.3.0/flink-doris-connector-1.16-26.3.0.jar',
                    },
                    {
                        value: '1.15',
                        label: 'For Flink 1.15',
                        gz: FLINK_SAME_SOURCE_2630,
                        Source: FLINK_SAME_SOURCE_2630,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.15/26.3.0/flink-doris-connector-1.15-26.3.0.jar',
                    },
                ],
            },
            {
                label: '26.2.0',
                value: '26.2.0',
                children: [
                    {
                        value: '2.2',
                        label: 'For Flink 2.2',
                        gz: FLINK_SAME_SOURCE_2620,
                        Source: FLINK_SAME_SOURCE_2620,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-2.2/26.2.0/flink-doris-connector-2.2-26.2.0.jar',
                    },
                    {
                        value: '2.1',
                        label: 'For Flink 2.1',
                        gz: FLINK_SAME_SOURCE_2620,
                        Source: FLINK_SAME_SOURCE_2620,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-2.1/26.2.0/flink-doris-connector-2.1-26.2.0.jar',
                    },
                    {
                        value: '2.0',
                        label: 'For Flink 2.0',
                        gz: FLINK_SAME_SOURCE_2620,
                        Source: FLINK_SAME_SOURCE_2620,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-2.0/26.2.0/flink-doris-connector-2.0-26.2.0.jar',
                    },
                    {
                        value: '1.20',
                        label: 'For Flink 1.20',
                        gz: FLINK_SAME_SOURCE_2620,
                        Source: FLINK_SAME_SOURCE_2620,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.20/26.2.0/flink-doris-connector-1.20-26.2.0.jar',
                    },
                    {
                        value: '1.19',
                        label: 'For Flink 1.19',
                        gz: FLINK_SAME_SOURCE_2620,
                        Source: FLINK_SAME_SOURCE_2620,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.19/26.2.0/flink-doris-connector-1.19-26.2.0.jar',
                    },
                    {
                        value: '1.18',
                        label: 'For Flink 1.18',
                        gz: FLINK_SAME_SOURCE_2620,
                        Source: FLINK_SAME_SOURCE_2620,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.18/26.2.0/flink-doris-connector-1.18-26.2.0.jar',
                    },
                    {
                        value: '1.17',
                        label: 'For Flink 1.17',
                        gz: FLINK_SAME_SOURCE_2620,
                        Source: FLINK_SAME_SOURCE_2620,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.17/26.2.0/flink-doris-connector-1.17-26.2.0.jar',
                    },
                    {
                        value: '1.16',
                        label: 'For Flink 1.16',
                        gz: FLINK_SAME_SOURCE_2620,
                        Source: FLINK_SAME_SOURCE_2620,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.16/26.2.0/flink-doris-connector-1.16-26.2.0.jar',
                    },
                    {
                        value: '1.15',
                        label: 'For Flink 1.15',
                        gz: FLINK_SAME_SOURCE_2620,
                        Source: FLINK_SAME_SOURCE_2620,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.15/26.2.0/flink-doris-connector-1.15-26.2.0.jar',
                    },
                ],
            },
            {
                label: '26.1.1',
                value: '26.1.1',
                children: [
                    {
                        value: '2.2',
                        label: 'For Flink 2.2',
                        gz: FLINK_SAME_SOURCE_2611,
                        Source: FLINK_SAME_SOURCE_2611,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-2.2/26.1.1/flink-doris-connector-2.2-26.1.1.jar',
                    },
                    {
                        value: '2.1',
                        label: 'For Flink 2.1',
                        gz: FLINK_SAME_SOURCE_2611,
                        Source: FLINK_SAME_SOURCE_2611,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-2.1/26.1.1/flink-doris-connector-2.1-26.1.1.jar',
                    },
                    {
                        value: '2.0',
                        label: 'For Flink 2.0',
                        gz: FLINK_SAME_SOURCE_2611,
                        Source: FLINK_SAME_SOURCE_2611,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-2.0/26.1.1/flink-doris-connector-2.0-26.1.1.jar',
                    },
                    {
                        value: '1.20',
                        label: 'For Flink 1.20',
                        gz: FLINK_SAME_SOURCE_2611,
                        Source: FLINK_SAME_SOURCE_2611,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.20/26.1.1/flink-doris-connector-1.20-26.1.1.jar',
                    },
                    {
                        value: '1.19',
                        label: 'For Flink 1.19',
                        gz: FLINK_SAME_SOURCE_2611,
                        Source: FLINK_SAME_SOURCE_2611,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.19/26.1.1/flink-doris-connector-1.19-26.1.1.jar',
                    },
                    {
                        value: '1.18',
                        label: 'For Flink 1.18',
                        gz: FLINK_SAME_SOURCE_2611,
                        Source: FLINK_SAME_SOURCE_2611,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.18/26.1.1/flink-doris-connector-1.18-26.1.1.jar',
                    },
                    {
                        value: '1.17',
                        label: 'For Flink 1.17',
                        gz: FLINK_SAME_SOURCE_2611,
                        Source: FLINK_SAME_SOURCE_2611,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.17/26.1.1/flink-doris-connector-1.17-26.1.1.jar',
                    },
                    {
                        value: '1.16',
                        label: 'For Flink 1.16',
                        gz: FLINK_SAME_SOURCE_2611,
                        Source: FLINK_SAME_SOURCE_2611,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.16/26.1.1/flink-doris-connector-1.16-26.1.1.jar',
                    },
                    {
                        value: '1.15',
                        label: 'For Flink 1.15',
                        gz: FLINK_SAME_SOURCE_2611,
                        Source: FLINK_SAME_SOURCE_2611,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.15/26.1.1/flink-doris-connector-1.15-26.1.1.jar',
                    },
                ],
            },
            {
                label: '26.0.0',
                value: '26.0.0',
                children: [
                    {
                        value: '2.2',
                        label: 'For Flink 2.2',
                        gz: FLINK_SAME_SOURCE_2600,
                        Source: FLINK_SAME_SOURCE_2600,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-2.2/26.0.0/flink-doris-connector-2.2-26.0.0.jar',
                    },
                    {
                        value: '2.1',
                        label: 'For Flink 2.1',
                        gz: FLINK_SAME_SOURCE_2600,
                        Source: FLINK_SAME_SOURCE_2600,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-2.1/26.0.0/flink-doris-connector-2.1-26.0.0.jar',
                    },
                    {
                        value: '2.0',
                        label: 'For Flink 2.0',
                        gz: FLINK_SAME_SOURCE_2600,
                        Source: FLINK_SAME_SOURCE_2600,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-2.0/26.0.0/flink-doris-connector-2.0-26.0.0.jar',
                    },
                    {
                        value: '1.20',
                        label: 'For Flink 1.20',
                        gz: FLINK_SAME_SOURCE_2600,
                        Source: FLINK_SAME_SOURCE_2600,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.20/26.0.0/flink-doris-connector-1.20-26.0.0.jar',
                    },
                    {
                        value: '1.19',
                        label: 'For Flink 1.19',
                        gz: FLINK_SAME_SOURCE_2600,
                        Source: FLINK_SAME_SOURCE_2600,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.19/26.0.0/flink-doris-connector-1.19-26.0.0.jar',
                    },
                    {
                        value: '1.18',
                        label: 'For Flink 1.18',
                        gz: FLINK_SAME_SOURCE_2600,
                        Source: FLINK_SAME_SOURCE_2600,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.18/26.0.0/flink-doris-connector-1.18-26.0.0.jar',
                    },
                    {
                        value: '1.17',
                        label: 'For Flink 1.17',
                        gz: FLINK_SAME_SOURCE_2600,
                        Source: FLINK_SAME_SOURCE_2600,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.17/26.0.0/flink-doris-connector-1.17-26.0.0.jar',
                    },
                    {
                        value: '1.16',
                        label: 'For Flink 1.16',
                        gz: FLINK_SAME_SOURCE_2600,
                        Source: FLINK_SAME_SOURCE_2600,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.16/26.0.0/flink-doris-connector-1.16-26.0.0.jar',
                    },
                    {
                        value: '1.15',
                        label: 'For Flink 1.15',
                        gz: FLINK_SAME_SOURCE_2600,
                        Source: FLINK_SAME_SOURCE_2600,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.15/26.0.0/flink-doris-connector-1.15-26.0.0.jar',
                    },
                ],
            },
            {
                label: '25.1.0',
                value: '25.1.0',
                children: [
                    {
                        value: '1.20',
                        label: 'For Flink 1.20',
                        gz: FLINK_SAME_SOURCE_2510,
                        Source: FLINK_SAME_SOURCE_2510,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.20/25.1.0/flink-doris-connector-1.20-25.1.0.jar',
                    },
                    {
                        value: '1.19',
                        label: 'For Flink 1.19',
                        gz: FLINK_SAME_SOURCE_2510,
                        Source: FLINK_SAME_SOURCE_2510,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.19/25.1.0/flink-doris-connector-1.19-25.1.0.jar',
                    },
                    {
                        value: '1.18',
                        label: 'For Flink 1.18',
                        gz: FLINK_SAME_SOURCE_2510,
                        Source: FLINK_SAME_SOURCE_2510,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.18/25.1.0/flink-doris-connector-1.18-25.1.0.jar',
                    },
                    {
                        value: '1.17',
                        label: 'For Flink 1.17',
                        gz: FLINK_SAME_SOURCE_2510,
                        Source: FLINK_SAME_SOURCE_2510,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.17/25.1.0/flink-doris-connector-1.17-25.1.0.jar',
                    },
                    {
                        value: '1.16',
                        label: 'For Flink 1.16',
                        gz: FLINK_SAME_SOURCE_2510,
                        Source: FLINK_SAME_SOURCE_2510,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.16/25.1.0/flink-doris-connector-1.16-25.1.0.jar',
                    },
                    {
                        value: '1.15',
                        label: 'For Flink 1.15',
                        gz: FLINK_SAME_SOURCE_2510,
                        Source: FLINK_SAME_SOURCE_2510,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.15/25.1.0/flink-doris-connector-1.15-25.1.0.jar',
                    },
                ],
            },
            {
                label: '24.0.1',
                value: '24.0.1',
                children: [
                    {
                        value: '1.20',
                        label: 'For Flink 1.20',
                        gz: FLINK_SAME_SOURCE_2401,
                        Source: FLINK_SAME_SOURCE_2401,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.20/24.0.1/flink-doris-connector-1.20-24.0.1.jar',
                    },
                    {
                        value: '1.19',
                        label: 'For Flink 1.19',
                        gz: FLINK_SAME_SOURCE_2401,
                        Source: FLINK_SAME_SOURCE_2401,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.19/24.0.1/flink-doris-connector-1.19-24.0.1.jar',
                    },
                    {
                        value: '1.18',
                        label: 'For Flink 1.18',
                        gz: FLINK_SAME_SOURCE_2401,
                        Source: FLINK_SAME_SOURCE_2401,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.18/24.0.1/flink-doris-connector-1.18-24.0.1.jar',
                    },
                    {
                        value: '1.17',
                        label: 'For Flink 1.17',
                        gz: FLINK_SAME_SOURCE_2401,
                        Source: FLINK_SAME_SOURCE_2401,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.17/24.0.1/flink-doris-connector-1.17-24.0.1.jar',
                    },
                    {
                        value: '1.16',
                        label: 'For Flink 1.16',
                        gz: FLINK_SAME_SOURCE_2401,
                        Source: FLINK_SAME_SOURCE_2401,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.16/24.0.1/flink-doris-connector-1.16-24.0.1.jar',
                    },
                    {
                        value: '1.15',
                        label: 'For Flink 1.15',
                        gz: FLINK_SAME_SOURCE_2401,
                        Source: FLINK_SAME_SOURCE_2401,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.15/24.0.1/flink-doris-connector-1.15-24.0.1.jar',
                    },
                ],
            },
            {
                label: '1.6.2',
                value: '1.6.2',
                children: [
                    {
                        value: '1.19',
                        label: 'For Flink 1.19',
                        gz: FLINK_SAME_SOURCE_162,
                        Source: FLINK_SAME_SOURCE_162,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.19/1.6.2/flink-doris-connector-1.19-1.6.2.jar',
                    },
                    {
                        value: '1.18',
                        label: 'For Flink 1.18',
                        gz: FLINK_SAME_SOURCE_162,
                        Source: FLINK_SAME_SOURCE_162,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.18/1.6.2/flink-doris-connector-1.18-1.6.2.jar',
                    },
                    {
                        value: '1.17',
                        label: 'For Flink 1.17',
                        gz: FLINK_SAME_SOURCE_162,
                        Source: FLINK_SAME_SOURCE_162,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.17/1.6.2/flink-doris-connector-1.17-1.6.2.jar',
                    },
                    {
                        value: '1.16',
                        label: 'For Flink 1.16',
                        gz: FLINK_SAME_SOURCE_162,
                        Source: FLINK_SAME_SOURCE_162,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.16/1.6.2/flink-doris-connector-1.16-1.6.2.jar',
                    },
                    {
                        value: '1.15',
                        label: 'For Flink 1.15',
                        gz: FLINK_SAME_SOURCE_162,
                        Source: FLINK_SAME_SOURCE_162,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.15/1.6.2/flink-doris-connector-1.15-1.6.2.jar',
                    },
                ],
            },
            {
                label: '1.5.2',
                value: '1.5.2',
                children: [
                    {
                        value: '1.18',
                        label: 'For Flink 1.18',
                        gz: FLINK_SAME_SOURCE_152,
                        Source: FLINK_SAME_SOURCE_152,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.18/1.5.2/flink-doris-connector-1.18-1.5.2.jar',
                    },
                    {
                        value: '1.17',
                        label: 'For Flink 1.17',
                        gz: FLINK_SAME_SOURCE_152,
                        Source: FLINK_SAME_SOURCE_152,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.17/1.5.2/flink-doris-connector-1.17-1.5.2.jar',
                    },
                    {
                        value: '1.16',
                        label: 'For Flink 1.16',
                        gz: FLINK_SAME_SOURCE_152,
                        Source: FLINK_SAME_SOURCE_152,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.16/1.5.2/flink-doris-connector-1.16-1.5.2.jar',
                    },
                    {
                        value: '1.15',
                        label: 'For Flink 1.15',
                        gz: FLINK_SAME_SOURCE_152,
                        Source: FLINK_SAME_SOURCE_152,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.15/1.5.2/flink-doris-connector-1.15-1.5.2.jar',
                    },
                ],
            },
            {
                label: '1.4.0',
                value: '1.4.0',
                children: [
                    {
                        value: '1.17',
                        label: 'For Flink 1.17',
                        gz: FLINK_SAME_SOURCE_140,
                        Source: FLINK_SAME_SOURCE_140,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.17/1.4.0/flink-doris-connector-1.17-1.4.0.jar',
                    },
                    {
                        value: '1.16',
                        label: 'For Flink 1.16',
                        gz: FLINK_SAME_SOURCE_140,
                        Source: FLINK_SAME_SOURCE_140,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.16/1.4.0/flink-doris-connector-1.16-1.4.0.jar',
                    },
                    {
                        value: '1.15',
                        label: 'For Flink 1.15',
                        gz: FLINK_SAME_SOURCE_140,
                        Source: FLINK_SAME_SOURCE_140,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.15/1.4.0/flink-doris-connector-1.15-1.4.0.jar',
                    },
                ],
            },
            {
                label: '1.3.0',
                value: '1.3.0',
                children: [
                    {
                        value: '1.16',
                        label: 'For Flink 1.16',
                        gz: 'https://downloads.apache.org/doris/flink-connector/1.3.0/apache-doris-flink-connector-1.16-1.3.0-src.tar.gz',
                        Source: 'https://downloads.apache.org/doris/flink-connector/1.3.0/apache-doris-flink-connector-1.16-1.3.0-src.tar.gz',
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.16/1.3.0/flink-doris-connector-1.16-1.3.0.jar',
                    },
                ],
            },
            {
                label: '1.2.1',
                value: '1.2.1',
                children: [
                    {
                        value: '1.15',
                        label: 'For Flink 1.15',
                        gz: 'https://downloads.apache.org/doris/flink-connector/1.2.1/apache-doris-flink-connector-1.15-1.2.1-src.tar.gz',
                        Source: 'https://downloads.apache.org/doris/flink-connector/1.2.1/apache-doris-flink-connector-1.15-1.2.1-src.tar.gz',
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.15/1.2.1/flink-doris-connector-1.15-1.2.1.jar',
                    },
                ],
            },
            {
                label: '1.1.1',
                value: '1.1.1',
                children: [
                    {
                        value: '1.14_2.12',
                        label: 'For Flink 1.14_2.12',
                        gz: 'https://downloads.apache.org/doris/flink-connector/1.1.1/apache-doris-flink-connector-1.14_2.12-1.1.1-src.tar.gz',
                        Source: 'https://downloads.apache.org/doris/flink-connector/1.1.1/apache-doris-flink-connector-1.14_2.12-1.1.1-src.tar.gz',
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.14_2.12/1.1.1/flink-doris-connector-1.14_2.12-1.1.1.jar',
                    },
                    {
                        value: '1.14_2.11',
                        label: 'For Flink 1.14_2.11',
                        gz: 'https://downloads.apache.org/doris/flink-connector/1.1.1/apache-doris-flink-connector-1.14_2.11-1.1.1-src.tar.gz',
                        Source: 'https://downloads.apache.org/doris/flink-connector/1.1.1/apache-doris-flink-connector-1.14_2.11-1.1.1-src.tar.gz',
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.14_2.11/1.1.1/flink-doris-connector-1.14_2.11-1.1.1.jar',
                    },
                ],
            },
            {
                label: '1.0.3',
                value: '1.0.3',
                children: [
                    {
                        value: '1.14_2.12',
                        label: 'For Flink 1.14_2.12',
                        gz: 'https://downloads.apache.org/doris/flink-connector/1.0.3/apache-doris-flink-connector-1.14_2.12-1.0.3-incubating-src.tar.gz',
                        Source: 'https://downloads.apache.org/doris/flink-connector/1.0.3/apache-doris-flink-connector-1.14_2.12-1.0.3-incubating-src.tar.gz',
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.14_2.12/1.0.3/flink-doris-connector-1.14_2.12-1.0.3.jar',
                    },
                    {
                        value: '1.13_2.12',
                        label: 'For Flink 1.13_2.12',
                        gz: 'https://downloads.apache.org/doris/flink-connector/1.0.3/apache-doris-flink-connector-1.13_2.12-1.0.3-incubating-src.tar.gz',
                        Source: 'https://downloads.apache.org/doris/flink-connector/1.0.3/apache-doris-flink-connector-1.13_2.12-1.0.3-incubating-src.tar.gz',
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.13_2.12/1.0.3/flink-doris-connector-1.13_2.12-1.0.3.jar',
                    },
                    {
                        value: '1.13_2.11',
                        label: 'For Flink 1.13_2.11',
                        gz: 'https://downloads.apache.org/doris/flink-connector/1.0.3/apache-doris-flink-connector-1.13_2.11-1.0.3-src.tar.gz',
                        Source: 'https://downloads.apache.org/doris/flink-connector/1.0.3/apache-doris-flink-connector-1.13_2.11-1.0.3-src.tar.gz',
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.13_2.11/1.0.3/flink-doris-connector-1.13_2.11-1.0.3.jar',
                    },
                    {
                        value: '1.12_2.12',
                        label: 'For Flink 1.12_2.12',
                        gz: 'https://downloads.apache.org/doris/flink-connector/1.0.3/apache-doris-flink-connector-1.12_2.12-1.0.3-incubating-src.tar.gz',
                        Source: 'https://downloads.apache.org/doris/flink-connector/1.0.3/apache-doris-flink-connector-1.12_2.12-1.0.3-incubating-src.tar.gz',
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.12_2.12/1.0.3/flink-doris-connector-1.12_2.12-1.0.3.jar',
                    },
                    {
                        value: '1.12_2.11',
                        label: 'For Flink 1.12_2.11',
                        gz: 'https://downloads.apache.org/doris/flink-connector/1.0.3/apache-doris-flink-connector-1.12_2.11-1.0.3-src.tar.gz',
                        Source: 'https://downloads.apache.org/doris/flink-connector/1.0.3/apache-doris-flink-connector-1.12_2.11-1.0.3-src.tar.gz',
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.12_2.11/1.0.3/flink-doris-connector-1.12_2.11-1.0.3.jar',
                    },
                    {
                        value: '1.11_2.12',
                        label: 'For Flink 1.11_2.12',
                        gz: 'https://downloads.apache.org/doris/flink-connector/1.0.3/apache-doris-flink-connector-1.11_2.12-1.0.3-incubating-src.tar.gz',
                        Source: 'https://downloads.apache.org/doris/flink-connector/1.0.3/apache-doris-flink-connector-1.11_2.12-1.0.3-incubating-src.tar.gz',
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/flink-doris-connector-1.11_2.12/1.0.3/flink-doris-connector-1.11_2.12-1.0.3.jar',
                    },
                ],
            },
        ],
    },
    {
        label: ToolsEnum.Spark,
        value: ToolsEnum.Spark,
        children: [
            {
                label: '26.1.0',
                value: '26.1.0',
                children: [
                    {
                        value: '4.1',
                        label: 'For Spark 4.1',
                        gz: SPARK_SAME_SOURCE_2610,
                        Source: SPARK_SAME_SOURCE_2610,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-spark-4.1/26.1.0/spark-doris-connector-spark-4.1-26.1.0.jar',
                    },
                    {
                        value: '3.5_2.12',
                        label: 'For Spark 3.5_2.12',
                        gz: SPARK_SAME_SOURCE_2610,
                        Source: SPARK_SAME_SOURCE_2610,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-spark-3.5/26.1.0/spark-doris-connector-spark-3.5-26.1.0.jar',
                    },
                    {
                        value: '3.4_2.12',
                        label: 'For Spark 3.4_2.12',
                        gz: SPARK_SAME_SOURCE_2610,
                        Source: SPARK_SAME_SOURCE_2610,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-spark-3.4/26.1.0/spark-doris-connector-spark-3.4-26.1.0.jar',
                    },
                    {
                        value: '3.3_2.12',
                        label: 'For Spark 3.3_2.12',
                        gz: SPARK_SAME_SOURCE_2610,
                        Source: SPARK_SAME_SOURCE_2610,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-spark-3.3/26.1.0/spark-doris-connector-spark-3.3-26.1.0.jar',
                    },
                    {
                        value: '3.2_2.12',
                        label: 'For Spark 3.2_2.12',
                        gz: SPARK_SAME_SOURCE_2610,
                        Source: SPARK_SAME_SOURCE_2610,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-spark-3.2/26.1.0/spark-doris-connector-spark-3.2-26.1.0.jar',
                    },
                    {
                        value: '3.1_2.12',
                        label: 'For Spark 3.1_2.12',
                        gz: SPARK_SAME_SOURCE_2610,
                        Source: SPARK_SAME_SOURCE_2610,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-spark-3.1/26.1.0/spark-doris-connector-spark-3.1-26.1.0.jar',
                    },
                    {
                        value: '2_2.11',
                        label: 'For Spark 2_2.11',
                        gz: SPARK_SAME_SOURCE_2610,
                        Source: SPARK_SAME_SOURCE_2610,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-spark-2/26.1.0/spark-doris-connector-spark-2-26.1.0.jar',
                    },
                ],
            },
            {
                label: '26.0.0',
                value: '26.0.0',
                children: [
                    {
                        value: '3.5_2.12',
                        label: 'For Spark 3.5_2.12',
                        gz: SPARK_SAME_SOURCE_2600,
                        Source: SPARK_SAME_SOURCE_2600,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-spark-3.5/26.0.0/spark-doris-connector-spark-3.5-26.0.0.jar',
                    },
                    {
                        value: '3.4_2.12',
                        label: 'For Spark 3.4_2.12',
                        gz: SPARK_SAME_SOURCE_2600,
                        Source: SPARK_SAME_SOURCE_2600,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-spark-3.4/26.0.0/spark-doris-connector-spark-3.4-26.0.0.jar',
                    },
                    {
                        value: '3.3_2.12',
                        label: 'For Spark 3.3_2.12',
                        gz: SPARK_SAME_SOURCE_2600,
                        Source: SPARK_SAME_SOURCE_2600,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-spark-3.3/26.0.0/spark-doris-connector-spark-3.3-26.0.0.jar',
                    },
                    {
                        value: '3.2_2.12',
                        label: 'For Spark 3.2_2.12',
                        gz: SPARK_SAME_SOURCE_2600,
                        Source: SPARK_SAME_SOURCE_2600,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-spark-3.2/26.0.0/spark-doris-connector-spark-3.2-26.0.0.jar',
                    },
                    {
                        value: '3.1_2.12',
                        label: 'For Spark 3.1_2.12',
                        gz: SPARK_SAME_SOURCE_2600,
                        Source: SPARK_SAME_SOURCE_2600,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-spark-3.1/26.0.0/spark-doris-connector-spark-3.1-26.0.0.jar',
                    },
                    {
                        value: '2_2.11',
                        label: 'For Spark 2_2.11',
                        gz: SPARK_SAME_SOURCE_2600,
                        Source: SPARK_SAME_SOURCE_2600,
                        Binary: 'https://repo1.maven.org/maven2/org/apache/doris/spark-doris-connector-spark-2/26.0.0/spark-doris-connector-spark-2-26.0.0.jar',
                    },
                ],
            },
            {
                label: '25.2.0',
                value: '25.2.0',
                children: [
                    {
                        value: '3.5_2.12',
                        label: 'For Spark 3.5_2.12',
                        gz: SPARK_SAME_SOURCE_2520,
                        Source: SPARK_SAME_SOURCE_2520,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-spark-3.5/25.2.0/spark-doris-connector-spark-3.5-25.2.0.jar',
                    },
                    {
                        value: '3.4_2.12',
                        label: 'For Spark 3.4_2.12',
                        gz: SPARK_SAME_SOURCE_2520,
                        Source: SPARK_SAME_SOURCE_2520,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-spark-3.4/25.2.0/spark-doris-connector-spark-3.4-25.2.0.jar',
                    },
                    {
                        value: '3.3_2.12',
                        label: 'For Spark 3.3_2.12',
                        gz: SPARK_SAME_SOURCE_2520,
                        Source: SPARK_SAME_SOURCE_2520,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-spark-3.3/25.2.0/spark-doris-connector-spark-3.3-25.2.0.jar',
                    },
                    {
                        value: '3.2_2.12',
                        label: 'For Spark 3.2_2.12',
                        gz: SPARK_SAME_SOURCE_2520,
                        Source: SPARK_SAME_SOURCE_2520,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-spark-3.2/25.2.0/spark-doris-connector-spark-3.2-25.2.0.jar',
                    },
                    {
                        value: '3.1_2.12',
                        label: 'For Spark 3.1_2.12',
                        gz: SPARK_SAME_SOURCE_2520,
                        Source: SPARK_SAME_SOURCE_2520,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-spark-3.1/25.2.0/spark-doris-connector-spark-3.1-25.2.0.jar',
                    },
                    {
                        value: '2_2.11',
                        label: 'For Spark 2_2.11',
                        gz: SPARK_SAME_SOURCE_2520,
                        Source: SPARK_SAME_SOURCE_2520,
                        Binary: 'https://repo1.maven.org/maven2/org/apache/doris/spark-doris-connector-spark-2/25.2.0/spark-doris-connector-spark-2-25.2.0.jar',
                    },
                ],
            },
            {
                label: '1.3.2',
                value: '1.3.2',
                children: [
                    {
                        value: '3.4_2.12',
                        label: 'For Spark 3.4_2.12',
                        gz: SPARK_SAME_SOURCE_132,
                        Source: SPARK_SAME_SOURCE_132,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-3.4_2.12/1.3.2/spark-doris-connector-3.4_2.12-1.3.2.jar',
                    },
                    {
                        value: '3.3_2.12',
                        label: 'For Spark 3.3_2.12',
                        gz: SPARK_SAME_SOURCE_132,
                        Source: SPARK_SAME_SOURCE_132,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-3.3_2.12/1.3.2/spark-doris-connector-3.3_2.12-1.3.2.jar',
                    },
                    {
                        value: '3.2_2.12',
                        label: 'For Spark 3.2_2.12',
                        gz: SPARK_SAME_SOURCE_132,
                        Source: SPARK_SAME_SOURCE_132,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-3.2_2.12/1.3.2/spark-doris-connector-3.2_2.12-1.3.2.jar',
                    },
                    {
                        value: '3.1_2.12',
                        label: 'For Spark 3.1_2.12',
                        gz: SPARK_SAME_SOURCE_132,
                        Source: SPARK_SAME_SOURCE_132,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-3.1_2.12/1.3.2/spark-doris-connector-3.1_2.12-1.3.2.jar',
                    },
                    {
                        value: '2.4_2.12',
                        label: 'For Spark 2.4_2.12',
                        gz: SPARK_SAME_SOURCE_132,
                        Source: SPARK_SAME_SOURCE_132,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-2.4_2.12/1.3.2/spark-doris-connector-2.4_2.12-1.3.2.jar',
                    },
                    {
                        value: '2.4_2.11',
                        label: 'For Spark 2.4_2.11',
                        gz: SPARK_SAME_SOURCE_132,
                        Source: SPARK_SAME_SOURCE_132,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-2.4_2.11/1.3.2/spark-doris-connector-2.4_2.11-1.3.2.jar',
                    },
                    {
                        value: '2.3_2.11',
                        label: 'For Spark 2.3_2.11',
                        gz: SPARK_SAME_SOURCE_132,
                        Source: SPARK_SAME_SOURCE_132,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-2.3_2.11/1.3.2/spark-doris-connector-2.3_2.11-1.3.2.jar',
                    },
                ],
            },
            {
                label: '1.2.0',
                value: '1.2.0',
                children: [
                    {
                        value: '3.2_2.12',
                        label: 'For Spark 3.2_2.12',
                        gz: SPARK_SAME_SOURCE_120,
                        Source: SPARK_SAME_SOURCE_120,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-3.2_2.12/1.2.0/spark-doris-connector-3.2_2.12-1.2.0.jar',
                    },
                    {
                        value: '3.1_2.12',
                        label: 'For Spark 3.1_2.12',
                        gz: SPARK_SAME_SOURCE_120,
                        Source: SPARK_SAME_SOURCE_120,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-3.1_2.12/1.2.0/spark-doris-connector-3.1_2.12-1.2.0.jar',
                    },
                    {
                        value: '2.3_2.11',
                        label: 'For Spark 2.3_2.11',
                        gz: SPARK_SAME_SOURCE_120,
                        Source: SPARK_SAME_SOURCE_120,
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-2.3_2.11/1.2.0/spark-doris-connector-2.3_2.11-1.2.0.jar',
                    },
                ],
            },
            {
                label: '1.1.0',
                value: '1.1.0',
                children: [
                    {
                        label: 'For Spark 3.2_2.12',
                        value: '3.2_2.12',
                        gz: 'https://downloads.apache.org/doris/spark-connector/1.1.0/apache-doris-spark-connector-3.2_2.12-1.1.0-src.tar.gz',
                        Source: 'https://downloads.apache.org/doris/spark-connector/1.1.0/apache-doris-spark-connector-3.2_2.12-1.1.0-src.tar.gz',
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-3.2_2.12/1.1.0/spark-doris-connector-3.2_2.12-1.1.0.jar',
                    },
                    {
                        label: 'For Spark 3.1_2.12',
                        value: '3.1_2.12',
                        gz: 'https://downloads.apache.org/doris/spark-connector/1.1.0/apache-doris-spark-connector-3.1_2.12-1.1.0-src.tar.gz',
                        Source: 'https://downloads.apache.org/doris/spark-connector/1.1.0/apache-doris-spark-connector-3.1_2.12-1.1.0-src.tar.gz',
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-3.1_2.12/1.1.0/spark-doris-connector-3.1_2.12-1.1.0.jar',
                    },
                    {
                        label: 'For Spark 2.3_2.11',
                        value: '2.3_2.11',
                        gz: 'https://downloads.apache.org/doris/spark-connector/1.1.0/apache-doris-spark-connector-2.3_2.11-1.1.0-src.tar.gz',
                        Source: 'https://downloads.apache.org/doris/spark-connector/1.1.0/apache-doris-spark-connector-2.3_2.11-1.1.0-src.tar.gz',
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-2.3_2.11/1.1.0/spark-doris-connector-2.3_2.11-1.1.0.jar',
                    },
                ],
            },
            {
                label: '1.0.1',
                value: '1.0.1',
                children: [
                    {
                        label: 'For Spark 3.1_2.12',
                        value: '3.1_2.12',
                        gz: 'https://downloads.apache.org/doris/spark-connector/1.0.1/apache-doris-spark-connector-3.1_2.12-1.0.1-incubating-src.tar.gz',
                        Source: 'https://downloads.apache.org/doris/spark-connector/1.0.1/apache-doris-spark-connector-3.1_2.12-1.0.1-incubating-src.tar.gz',
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-3.1_2.12/1.0.1/spark-doris-connector-3.1_2.12-1.0.1.jar',
                    },
                    {
                        label: 'For Spark 2.3_2.11',
                        value: '2.3_2.11',
                        gz: 'https://downloads.apache.org/doris/spark-connector/1.0.1/apache-doris-spark-connector-2.3_2.11-1.0.1-incubating-src.tar.gz',
                        Source: 'https://downloads.apache.org/doris/spark-connector/1.0.1/apache-doris-spark-connector-2.3_2.11-1.0.1-incubating-src.tar.gz',
                        Binary: 'https://repository.apache.org/content/repositories/releases/org/apache/doris/spark-doris-connector-2.3_2.11/1.0.1/spark-doris-connector-2.3_2.11-1.0.1.jar',
                    },
                ],
            },
        ],
    },
    {
        label: ToolsEnum.StreamLoader,
        value: ToolsEnum.StreamLoader,
        children: [
            {
                label: '1.0.3',
                value: '1.0.3',
                children: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-streamloader-1.0.3-bin-x64.tar.gz`,
                        Binary: `${ORIGIN}apache-doris-streamloader-1.0.3-bin-x64.tar.gz`,
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-streamloader-1.0.3-bin-arm64.tar.gz`,
                        Binary: `${ORIGIN}apache-doris-streamloader-1.0.3-bin-arm64.tar.gz`,
                    },
                ],
                source: 'https://downloads.apache.org/doris/doris-streamloader/1.0.3/apache-doris-streamloader-1.0.3-src.tar.gz',
            },
            {
                label: '1.0.2',
                value: '1.0.2',
                children: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-streamloader-1.0.2-bin-x64.tar.gz`,
                        Binary: `${ORIGIN}apache-doris-streamloader-1.0.2-bin-x64.tar.gz`,
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-streamloader-1.0.2-bin-arm64.tar.gz`,
                        Binary: `${ORIGIN}apache-doris-streamloader-1.0.2-bin-arm64.tar.gz`,
                    },
                ],
                source: 'https://downloads.apache.org/doris/doris-streamloader/1.0.2/apache-doris-streamloader-1.0.2-src.tar.gz',
            },
            {
                label: '1.0.1',
                value: '1.0.1',
                children: [
                    {
                        label: CPUEnum.X64,
                        value: CPUEnum.X64,
                        gz: `${ORIGIN}apache-doris-streamloader-1.0.1-bin-x64.tar.xz`,
                        Binary: `${ORIGIN}apache-doris-streamloader-1.0.1-bin-x64.tar.xz`,
                    },
                    {
                        label: CPUEnum.ARM64,
                        value: CPUEnum.ARM64,
                        gz: `${ORIGIN}apache-doris-streamloader-1.0.1-bin-arm64.tar.xz`,
                        Binary: `${ORIGIN}apache-doris-streamloader-1.0.1-bin-arm64.tar.xz`,
                    },
                ],
                source: 'https://downloads.apache.org/doris/doris-streamloader/1.0.1/apache-doris-streamloader-1.0.1-src.tar.gz',
            },
        ],
    },
    {
        label: ToolsEnum.Operator,
        value: ToolsEnum.Operator,
        children: DORIS_OPERATOR_VERSIONS,
    },
];

/* ── maintained / archived views ───────────────────────────────────────────
 * Derived from ACTIVE_CORE_BRANCHES and ACTIVE_TOOL_LINES so there is exactly
 * one place to edit when a branch is promoted or retired.
 * ------------------------------------------------------------------------ */

export const ACTIVE_VERSIONS: AllVersionOption[] = ALL_VERSIONS.filter(branch =>
    ACTIVE_CORE_BRANCHES.includes(branch.value),
);

export const ARCHIVED_VERSIONS: AllVersionOption[] = ALL_VERSIONS.filter(
    branch => !ACTIVE_CORE_BRANCHES.includes(branch.value),
);

const splitToolVersions = (keepActive: boolean) =>
    TOOL_VERSIONS.map(tool => ({
        ...tool,
        children: tool.children.filter(
            version => isActiveToolVersion(tool.value as ToolsEnum, version.value) === keepActive,
        ),
    })).filter(tool => tool.children.length > 0);

export const ACTIVE_TOOL_VERSIONS = splitToolVersions(true);
export const ARCHIVED_TOOL_VERSIONS = splitToolVersions(false);

/**
 * The head of every maintained branch, newest branch first — what the quick
 * download card offers. Labelled the way the versioning doc labels them:
 * the newest branch is Latest, the oldest maintained one is Stable, and any
 * branch in between is simply maintained.
 */
export const ACTIVE_HEADS: { version: string; label: string; branch: string }[] = ACTIVE_VERSIONS.map(
    (branch, index) => ({
        branch: branch.value,
        version: branch.children[0].value,
        label:
            index === 0 ? 'Latest' : index === ACTIVE_VERSIONS.length - 1 ? 'Stable' : 'Maintained',
    }),
);

/** Use the packaged source version, which can include an RC suffix. */
export function coreDownloadUrl(
    release: CoreRelease,
    cpu: string,
    tarball: DownloadTypeEnum,
    file: 'gz' | 'asc' | 'sha512',
): string {
    if (!release.items) return release.source;
    const build = release.items.find(item => item.value === cpu) ?? release.items[0];
    if (!build) return '';
    if (tarball === DownloadTypeEnum.Binary) return build[file];

    const source = `${build.source}apache-doris-${build.version}-src.tar.gz`;
    return file === 'gz' ? source : `${source}.${file}`;
}

/** Every CPU build of one core release, wherever that release lives. */
export function findCoreRelease(version: string) {
    for (const branch of ALL_VERSIONS) {
        const release = branch.children.find(child => child.value === version);
        if (release) return release;
    }
    return undefined;
}

export const RUN_ANYWHERE = [
    {
        title: 'Doris on bare metal',
        description: 'A platform for visualized cluster deployment on bare metal or VM.',
        link: 'https://doris.apache.org/docs/install/deploy-manually/integrated-storage-compute-deploy-manually',
    },
    {
        title: 'Doris on Kubernetes',
        description: 'Create, configure and manage Doris clusters on Kubernetes',
        link: 'https://doris.apache.org/docs/install/deploy-on-kubernetes/separating-storage-compute/install-doris-cluster',
    },
    {
        title: 'Doris on AWS',
        description: 'Deploy Doris on AWS with CloudFormation templates',
        link: 'https://doris.apache.org/docs/install/deploy-on-cloud/doris-on-aws',
    },
];

export const DOWNLOAD_PDFS = [
    {
        version: '4.x',
        filename: 'Apache Doris 中文手册（v4.x）.pdf',
        link: 'https://doris.apache.org/pdf/Apache_Doris_v4_x_j3h8d6b1v0.pdf',
    },
    {
        version: '3.x',
        filename: 'Apache Doris 中文手册（v3.x）.pdf',
        link: 'https://doris.apache.org/pdf/Apache_Doris_v3_x_t5x7q9z2y4.pdf',
    },
    {
        version: '2.1',
        filename: 'Apache Doris 中文手册（v2.1）.pdf',
        link: 'https://doris.apache.org/pdf/Apache_Doris_v2_1_c8bc030188.pdf',
    },
    {
        version: '2.0',
        filename: 'Apache Doris 中文手册（v2.0）.pdf',
        link: 'https://doris.apache.org/pdf/Apache_Doris_v2_0_0b89998444.pdf',
    },
];
