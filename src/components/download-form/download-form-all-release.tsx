import {translate} from '@docusaurus/Translate';
import React, { useEffect } from 'react';
import { Form, message } from 'antd';
import { type AllVersionOption, coreDownloadUrl, DownloadTypeEnum } from '@site/src/constant/download.data';
import FormSelect from '../form-select/form-select';
import { useForm, useWatch } from 'antd/es/form/Form';
import copy from 'copy-to-clipboard';
import {DOWNLOAD_TYPE_LABELS, DOWNLOAD_UNAVAILABLE_LABEL, DOWNLOAD_UNAVAILABLE_NOTE} from './download-labels';
import {isDownloadAvailable} from '@site/src/utils/download-recovery';

interface DownloadFormProps {
    versions: AllVersionOption[];
    onValuesChange?: (values: any) => void;
    /** Render only the form, without the card chrome — used inside the archive card. */
    bare?: boolean;
    /** 'archive' re-tones the popup and the download button for retired releases. */
    tone?: 'primary' | 'archive';
}
export default function DownloadFormAllRelease(props: DownloadFormProps) {
    const { versions, bare = false, tone = 'primary' } = props;
    const isArchive = tone === 'archive';
    const popupExtraClass = isArchive ? 'form-select-select--archive' : '';
    const [form] = useForm();
    const [branchId, version] = useWatch('version', form) || [versions[0].value, versions[0].children[0].value];
    const architecture = useWatch('architecture', form);
    const tarBall = useWatch('tarBall', form) || DownloadTypeEnum.Binary;

    const release = versions.find(branch => branch.value === branchId)
        ?.children.find(child => child.value === version);
    const builds = release?.items;

    const selectedLink = (file: 'gz' | 'asc' | 'sha512') =>
        release ? coreDownloadUrl(release, architecture, tarBall, file) : '';

    useEffect(() => {
        if (builds?.length) {
            form.setFieldValue('architecture', builds[0].value);
        }
    }, [builds, form]);

    const download = selectedLink('gz');
    const available = isDownloadAvailable(download);

    const formBody = (
        <Form
            validateMessages={{required: translate({id: 'landing.download.required', message: 'Select an option.'})}}
            form={form}
            onFinish={() => {
                if (available) window.open(download, '_blank');
            }}
            initialValues={{
                version: [versions[0].value, versions[0].children[0].value],
                tarBall: DownloadTypeEnum.Binary,
            }}
            onValuesChange={(changedValues, values) => props.onValuesChange?.(values)}
        >
            <Form.Item name="version" rules={[{ required: true }]}>
                <FormSelect
                    placeholder={translate({id: "landing.downloadformallrelease.001", message: "Version"})}
                    label={translate({id: "landing.downloadformallrelease.002", message: "Version"})}
                    isCascader={true}
                    popupExtraClass={popupExtraClass}
                    displayRender={label => {
                        return label.length > 0 ? label[label.length - 1] : '';
                    }}
                    options={versions}
                />
            </Form.Item>
            {!!builds?.length && (
                <Form.Item name="architecture" rules={[{ required: true }]}>
                    <FormSelect
                        placeholder={translate({id: "landing.downloadformallrelease.003", message: "Architecture"})}
                        label={translate({id: "landing.downloadformallrelease.004", message: "Architecture"})}
                        isCascader={false}
                        popupExtraClass={popupExtraClass}
                        options={builds}
                    />
                </Form.Item>
            )}
            {!!builds?.length && (
                <Form.Item name="tarBall" rules={[{ required: true }]}>
                    <FormSelect
                        placeholder={translate({id: "landing.downloadformallrelease.005", message: "Tarball"})}
                        label={translate({id: "landing.downloadformallrelease.006", message: "Tarball"})}
                        isCascader={false}
                        popupExtraClass={popupExtraClass}
                        options={[
                            {
                                label: DOWNLOAD_TYPE_LABELS[DownloadTypeEnum.Binary],
                                value: DownloadTypeEnum.Binary,
                            },
                            {
                                label: DOWNLOAD_TYPE_LABELS[DownloadTypeEnum.Source],
                                value: DownloadTypeEnum.Source,
                            },
                        ]}
                    />
                </Form.Item>
            )}

            {download && !available && <p role="status" className="mt-2 text-center text-sm">{DOWNLOAD_UNAVAILABLE_NOTE}</p>}
            <Form.Item style={{ marginBottom: 0 }} colon={false}>
                <button
                    type="submit"
                    disabled={!available}
                    className={`w-full text-lg ${isArchive ? 'download-next__archive-button' : 'button-primary'}`}
                >
                    {download && !available ? DOWNLOAD_UNAVAILABLE_LABEL : translate({id: "landing.downloadformallrelease.007", message: "Download"})}
                </button>
            </Form.Item>
            {!!builds?.length && (
                <>
                    <button type="button" disabled={!available}
                        className="flex w-full cursor-pointer text-primary items-center mt-4 justify-center"
                        onClick={() => {
                            if (!available) return;
                            copy(download);
                            message.success(translate({id: 'landing.download.copied', message: 'Copied'}));
                        }}
                    >
                        <span className="mr-2">{translate({id: "landing.downloadformallrelease.008", message: "Copy link"})}</span>
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none">
                            <rect
                                x="2.5"
                                y="5.5"
                                width="8"
                                height="8"
                                rx="0.564706"
                                stroke="var(--brand-primary)"
                                strokeWidth="1.2"
                            />
                            <path
                                fillRule="evenodd"
                                clipRule="evenodd"
                                d="M6.0999 1.89996C5.43716 1.89996 4.8999 2.43722 4.8999 3.09996V5.49995H6.0999V3.09996L12.8999 3.09996V9.89996H10.5V11.1H12.8999C13.5626 11.1 14.0999 10.5627 14.0999 9.89996V3.09996C14.0999 2.43722 13.5626 1.89996 12.8999 1.89996H6.0999Z"
                                fill="var(--brand-primary)"
                            />
                        </svg>
                    </button>
                    <div className="flex justify-center mt-4">
                        <button type="button" disabled={!isDownloadAvailable(selectedLink('asc'))}
                            className="inline-flex items-center text-[#8592A6] cursor-pointer hover:underline hover:text-primary"
                            onClick={() => {
                                const url = selectedLink('asc');
                                if (isDownloadAvailable(url)) window.open(url, '_blank');
                            }}
                        >
                            ASC
                        </button>
                        <button type="button" disabled={!isDownloadAvailable(selectedLink('sha512'))}
                            className="inline-flex items-center ml-4 text-[#8592A6] hover:text-primary cursor-pointer hover:underline"
                            onClick={() => {
                                const url = selectedLink('sha512');
                                if (isDownloadAvailable(url)) window.open(url, '_blank');
                            }}
                        >
                            SHA-512
                        </button>
                    </div>
                </>
            )}
        </Form>
    );

    if (bare) return formBody;

    return (
        <div className="rounded-lg border border-b-[0.375rem] border-primary px-8 pt-[3.125rem] pb-[2.1875rem]">
            <div className="mb-8 text-xl font-medium text-left">{translate({id: "landing.downloadformallrelease.009", message: "Downloads"})}</div>
            {formBody}
        </div>
    );
}
