var assert = require("assert");
var FrameDecoder = require("../../core/util/FrameDecoder.js").FrameDecoder;
var JsonClient = require("../../core/rpc-json/json-client.js");
var JsonServer = require("../../core/rpc-json/json-server.js");

function frame(value) {
    var payload = Buffer.from(value);
    var result = Buffer.allocUnsafe(payload.length + 4);
    result.writeUInt32BE(result.length, 0);
    payload.copy(result, 4);
    return result;
}

describe("frame decoder and json protocol", function () {
    it("decodes fragmented and coalesced frames", function () {
        var decoded = [];
        var decoder = new FrameDecoder({
            onFrame: function (payload) { decoded.push(payload.toString()); }
        });
        var packets = Buffer.concat([frame("one"), frame("two")]);

        decoder.feed(packets.slice(0, 1));
        decoder.feed(packets.slice(1, 5));
        decoder.feed(packets.slice(5));

        assert.deepStrictEqual(decoded, ["one", "two"]);
    });

    it("rejects invalid and oversized frame lengths", function () {
        var errors = [];
        var decoder = new FrameDecoder({
            maxFrameLength: 8,
            onFrame: function () {},
            onError: function (error) { errors.push(error.message); }
        });

        var zero = Buffer.alloc(4);
        decoder.feed(zero);
        var oversized = Buffer.alloc(4);
        oversized.writeUInt32BE(9, 0);
        decoder.feed(oversized);

        assert.strictEqual(errors.length, 2);
        assert.ok(/invalid frame length/.test(errors[0]));
        assert.ok(/invalid frame length/.test(errors[1]));
    });

    it("keeps JSON response arguments under the public Arguments field", function () {
        var client = new JsonClient();
        var server = new JsonServer();
        var response;
        client.on("message", function (message) { response = message; });

        var request = client.compose({iRequestId: 1, sFuncName: "echo", appBuffer: ["request"]});
        server.on("message", function (message) {
            client.feed(server.compose({
                origin: message.origin,
                iResultCode: 0,
                sResultDesc: "",
                appBuffer: ["reply"]
            }));
        });
        server.feed(request.slice(0, 3));
        server.feed(request.slice(3));

        assert.deepStrictEqual(response.origin.Arguments, ["reply"]);
        assert.strictEqual(response.origin.Arugments, undefined);
    });

    it("reports malformed JSON without throwing from feed", function () {
        var client = new JsonClient();
        var error;
        client.on("error", function (value) { error = value; });
        client.feed(frame("not-json"));

        assert.ok(error instanceof Error);
        assert.strictEqual(client._decoder._bufferLength, 0);
    });

    it("resets after a frame handler error and accepts the next frame", function () {
        var decoded = [];
        var errors = [];
        var shouldFail = true;
        var decoder = new FrameDecoder({
            onFrame: function (payload) {
                if (shouldFail) {
                    shouldFail = false;
                    throw new Error("handler failed");
                }
                decoded.push(payload.toString());
            },
            onError: function (error) { errors.push(error); }
        });

        assert.doesNotThrow(function () { decoder.feed(frame("bad")); });
        assert.strictEqual(decoder._bufferLength, 0);
        decoder.feed(frame("good"));

        assert.strictEqual(errors.length, 1);
        assert.strictEqual(errors[0].message, "handler failed");
        assert.deepStrictEqual(decoded, ["good"]);
    });
});
