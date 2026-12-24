const SuiteCloudJestConfiguration = require('@oracle/suitecloud-unit-testing/jest-configuration/SuiteCloudJestConfiguration')
const { defaultProjectFolder } = require('./suitecloud.config')

module.exports = {
  ...SuiteCloudJestConfiguration.build({
    projectFolder: defaultProjectFolder,
    projectType: SuiteCloudJestConfiguration.ProjectType.ACP
  }),
  testMatch: ['**/__tests__/**/*.test.js']
}
