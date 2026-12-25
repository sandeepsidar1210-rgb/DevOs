const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");
const config = getDefaultConfig(__dirname);
// Only the portable contracts are visible outside the native package.
config.watchFolders.push(path.resolve(__dirname, "../shared"));
config.resolver.extraNodeModules = { zod: path.resolve(__dirname, "node_modules/zod") };
module.exports = config;
