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

describe("TUP health responses", function () {
    var AdapterProxy = require("../../core/client/AdapterProxy.js").AdapterProxy;
    var errors = require("../../core/util/TarsError.js").TarsError;

    function receive(method, body, code) {
        var client = new TarsClient();
        client._version = TarsStream.Tup.TUP_SIMPLE;
        var result;
        var pending = {
            request: {sFuncName: method},
            clearTimeout: function () {},
            adapter: {finishInvoke: function () {}},
            promise: {
                resolve: function (value) { result = value.response.tup.readInt32("", 0); },
                reject: function (err) { result = err.error.code; }
            }
        };
        client.on("message", function (message) {
            AdapterProxy.prototype.doResponse.call({
                _pTimeoutQueueY: {pop: function (id) { assert.strictEqual(id, 7); return pending; }}
            }, message);
        });
        var packet = new (require("../../core/rpc-tars/RequestF.js").tars.RequestPacket)();
        packet.iVersion = client._version;
        packet.iRequestId = 7;
        packet.sFuncName = "";
        packet.sBuffer = body;
        packet.status.insert("STATUS_RESULT_CODE", String(code));
        var os = new TarsStream.TarsOutputStream();
        packet._writeTo(os);
        client._decode(os.getBinBuffer().toNodeBuffer());
        return result;
    }

    it("accepts a missing payload only for a successful ping", function () {
        var empty = new TarsStream.BinBuffer();
        assert.strictEqual(receive("tars_ping", empty, 0), 0);
        assert.strictEqual(receive("echo", empty, 0), errors.CLIENT.DECODE_ERROR);
        assert.strictEqual(receive("tars_ping", empty, -3), -3);
    });

    it("preserves empty maps and explicit ping results", function () {
        var attrs = new TarsStream.UniAttribute();
        attrs.tupVersion = TarsStream.Tup.TUP_SIMPLE;
        assert.strictEqual(receive("tars_ping", attrs.encode(), 0), 0);
        attrs.writeInt32("", 0);
        assert.strictEqual(receive("tars_ping", attrs.encode(), 0), 0);
        attrs.writeInt32("", 42);
        assert.strictEqual(receive("tars_ping", attrs.encode(), 0), 42);
    });
});
