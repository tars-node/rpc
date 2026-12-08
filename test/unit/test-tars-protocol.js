var assert = require("assert");
var TarsStream = require("@tars/stream");
var TarsClient = require("../../core/rpc-tars/tars-client.js");
var TarsServer = require("../../core/rpc-tars/tars-server.js");

describe("tars protocol framing", function () {
    it("round-trips a fragmented request and response", function () {
        var client = new TarsClient();
        var server = new TarsServer();
        var requestResult;
        var responseResult;
        var emptyBuffer = new TarsStream.BinBuffer();

        client.on("message", function (message) { responseResult = message; });
        server.on("message", function (message) {
            requestResult = message;
            serverResponse(server, client, message, emptyBuffer);
        });

        var request = client.compose({
            iRequestId: 7,
            sServantName: "Demo.Obj",
            sFuncName: "echo",
            appBuffer: emptyBuffer
        });
        server.feed(request.slice(0, 2));
        server.feed(Buffer.concat([request.slice(2, 6), request.slice(6)]));

        assert.strictEqual(requestResult.origin.iRequestId, 7);
        assert.strictEqual(requestResult.origin.sFuncName, "echo");
        assert.strictEqual(responseResult.iRequestId, 7);
        assert.strictEqual(responseResult.iResultCode, 0);
    });

    it("reports malformed frames through the error event", function () {
        var server = new TarsServer();
        var error;
        server.on("error", function (value) { error = value; });

        var invalidLength = Buffer.alloc(4);
        invalidLength.writeUInt32BE(3, 0);
        server.feed(invalidLength);

        assert.ok(error instanceof Error);
        assert.strictEqual(server._decoder._bufferLength, 0);
    });
});

function serverResponse(server, client, message, emptyBuffer) {
    client.feed(server.compose({
        origin: message.origin,
        iResultCode: 0,
        sResultDesc: "",
        appBuffer: emptyBuffer
    }));
}
