export const cleanVersion = (value: string): string => {
    return value.replace(/^[\^~]/, "");
};
