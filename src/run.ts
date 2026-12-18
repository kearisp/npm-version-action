import * as core from "@actions/core";
import {FileSystem} from "@wocker/helpers";
import {PackageJson} from "./makes/PackageJson.js";
import {parseDependencies, setupDependency, setupVersion} from "./utils/index.js";


export const run = async (fs: FileSystem = new FileSystem(process.cwd())): Promise<void> => {
    const tag = core.getInput("tag"),
          registryUrl = core.getInput("registry-url"),
          dependencies = parseDependencies(core.getInput("dependencies")),
          dependenciesTag = core.getInput("dependencies-tag");

    if(!tag && dependencies.length === 0) {
        throw new Error("Nothing to do: provide tag and/or dependencies");
    }

    const packageJson = PackageJson.make(fs);

    if(tag) {
        await setupVersion(packageJson, tag, registryUrl);
    }

    for(const dependency of dependencies) {
        await setupDependency(packageJson, dependency, dependenciesTag, registryUrl);
    }

    if(packageJson.isDirty()) {
        packageJson.save();
    }
};
