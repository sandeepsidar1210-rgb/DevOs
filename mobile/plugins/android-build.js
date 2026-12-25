const { withAppBuildGradle, withProjectBuildGradle } = require("expo/config-plugins");

module.exports = config => withAppBuildGradle(withProjectBuildGradle(config, root => {
  const include = 'apply from: "../scripts/windows-paths.gradle"';
  if (!root.modResults.contents.includes(include)) root.modResults.contents += "\n" + include + "\n";
  return root;
}), project => {
  const gradle = project.modResults;
  const include = 'apply from: "../../scripts/distribution.gradle"';
  if (gradle.contents.includes(include)) return project;
  // Never use Expo's generated debug key for release.
  const pattern = /(release\s*\{[^{}]*?)signingConfig signingConfigs\.debug/;
  if (!pattern.test(gradle.contents)) throw Error("Review changed Android signing template");
  gradle.contents = gradle.contents.replace(pattern, "$1signingConfig null") + "\n" + include + "\n";
  return project;
});
