import * as core from "@actions/core";
import {Version} from "@wocker/helpers";
import {DEPENDENCY_KEYS} from "../env.js";
import {PackageJson} from "../makes/PackageJson.js";
import {cleanVersion} from "./cleanVersion.js";
import {findTagVersion} from "./findTagVersion.js";
import {npmView} from "./npmView.js";
import {DependencyConfig} from "./parseDependencies.js";


export const setupDependency = async (packageJson: PackageJson, dependency: DependencyConfig, inputTag: string, registryUrl: string): Promise<void> => {
    const {name, overrides} = dependency;

    const {distTags} = await npmView(name, registryUrl),
          latestVersion = distTags.latest || "";

    core.info(`Found dist-tags for ${name}: ${JSON.stringify(distTags)}`);

    let replacedVersion = "";

    for(const key of DEPENDENCY_KEYS) {
        const raw = packageJson.get([key, name]);

        if(typeof raw !== "string") {
            continue;
        }

        const depVersion = cleanVersion(raw);

        if(!Version.valid(depVersion)) {
            core.info(`Version of ${name} in ${key} is not a plain semver version, skipped: ${raw}`);
            continue;
        }

        if(latestVersion && Version.parse(depVersion).compare(latestVersion) <= 0) {
            continue;
        }

        const tagVersion = inputTag
            ? findTagVersion({[inputTag]: distTags[inputTag] || ""}, depVersion)
            : findTagVersion(distTags, depVersion);

        if(!tagVersion) {
            continue;
        }

        packageJson.set([key, name], `^${tagVersion}`);
        replacedVersion = tagVersion;
        core.info(`Version of ${name} in ${key} changed ${depVersion} -> ^${tagVersion}`);
    }

    if(!replacedVersion) {
        return;
    }

    for(const override of overrides) {
        packageJson.set(["overrides", override, name], `^${replacedVersion}`);
        core.info(`Version of ${name} in ${override} overrides set ^${replacedVersion}`);
    }
};
