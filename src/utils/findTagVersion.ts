import {Version} from "@wocker/helpers";


export const findTagVersion = (distTags: Record<string, string>, version: string): string => {
    return Object.values(distTags)
        .filter((tagVersion) => tagVersion.startsWith(version) && Version.valid(tagVersion))
        .sort((a, b) => Version.parse(b).compare(a))[0] || "";
};
