export type DependencyConfig = {
    name: string;
    overrides: string[];
};

export const parseDependencies = (input: string): DependencyConfig[] => {
    return input
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
            const [name, overrides = ""] = line.split(/:(.*)/s);

            return {
                name: name.trim(),
                overrides: overrides.split(/\s+/).filter(Boolean)
            };
        })
        .filter(({name}) => !!name);
};
