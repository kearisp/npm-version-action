import {getExecOutput} from "@actions/exec";


export type PackageInfo = {
    versions: string[];
    distTags: Record<string, string>;
};

export const npmView = async (packageName: string, registryUrl?: string): Promise<PackageInfo> => {
    const args = ["view", packageName, "versions", "dist-tags", "--json"];

    if(registryUrl) {
        args.push("--registry", registryUrl);
    }

    const {exitCode, stdout, stderr} = await getExecOutput("npm", args, {
        silent: true,
        ignoreReturnCode: true
    });

    if(exitCode !== 0) {
        if(/\bE404\b/.test(stdout) || /\bE404\b/.test(stderr)) {
            return {versions: [], distTags: {}};
        }

        throw new Error(`Failed to fetch package info for ${packageName}: ${stderr.trim() || stdout.trim()}`);
    }

    if(!stdout.trim()) {
        return {versions: [], distTags: {}};
    }

    let data = JSON.parse(stdout);

    if(Array.isArray(data)) {
        data = data[data.length - 1] || {};
    }

    const versions = data.versions;

    return {
        versions: Array.isArray(versions) ? versions : typeof versions === "string" ? [versions] : [],
        distTags: data["dist-tags"] || {}
    };
};
