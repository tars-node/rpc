var assert = require("assert");
var packageJson = require("../../package.json");

var expectedVersions = {
    "@tars/dyeing": "2.0.1",
    "@tars/monitor": "2.1.4",
    "@tars/registry": "2.0.6",
    "@tars/stream": "2.1.0",
    "@tars/utils": "2.1.0"
};

describe("rpc dependency versions", function () {
    it("declares the upgraded @tars dependency ranges", function () {
        Object.keys(expectedVersions).forEach(function (name) {
            assert.strictEqual(packageJson.dependencies[name], "^" + expectedVersions[name]);
        });
    });

    it("installs versions matching the declared @tars dependencies", function () {
        Object.keys(expectedVersions).forEach(function (name) {
            assert.strictEqual(require(name + "/package.json").version, expectedVersions[name]);
        });
    });
});
