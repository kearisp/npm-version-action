import * as core from "@actions/core";
import {PackageJson} from "../makes/PackageJson.js";
import {escapeRegExp} from "./escapeRegExp.js";
import {npmView} from "./npmView.js";


export const setupVersion = async (packageJson: PackageJson, tag: string, registryUrl: string): Promise<void> => {
    const name = packageJson.name,
          version = packageJson.version;

    if(!version) {
        throw new Error("Version field is missing in package.json");
    }

    const {versions} = name
        ? await npmView(name, registryUrl)
        : {versions: []};

    const regExp = new RegExp(`^${escapeRegExp(version)}-${escapeRegExp(tag)}\\.(\\d+)$`);

    const lastIndex = versions.reduce((index, publishedVersion) => {
        const [, currentIndex] = regExp.exec(publishedVersion) || [];

        return currentIndex ? Math.max(index, parseInt(currentIndex)) : index;
    }, -1);

    const newVersion = `${version}-${tag}.${lastIndex + 1}`;

    packageJson.version = newVersion;

    core.info(`NPM version changed: ${version} -> ${newVersion}.`);
};
