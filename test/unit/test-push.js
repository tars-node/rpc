var assert = require("assert");
var AdapterProxy = require("../../core/client/AdapterProxy").AdapterProxy;
var ServantProxy = require("../../core/client/ServantProxy").ServantProxy;
var TarsCurrent = require("../../core/server/TarsCurrent").TarsCurrent;
var Client = require("../../core/rpc-tars/tars-client");
var Server = require("../../core/rpc-tars/tars-server");

describe("TARS push on a shared TCP stream", function () {
    it("preserves the RPC reply and filters control frames and removed listeners", function (done) {
        var proxy = new ServantProxy();
        var adapter = new AdapterProxy();
        adapter.worker = proxy._worker = {};
        var current = new TarsCurrent();
        var server = new Server();
        var client = new Client();
        var messages = [];
        current._origin = {iVersion: 1, iRequestId: 17};
        current._adapter = {isTarsProtocol: function () { return true; }};
        current._transceiver = {send: function (packet) {
            var data = server.compose(packet);
            client.feed(data.slice(0, 2));
            client.feed(data.slice(2));
        }};
        client.on("message", function (msg) { adapter.doResponse(msg); });
        function receive(data, packet) {
            messages.push([data.toString("hex"), packet.status.get("TARS_FUNC")]);
        }
        proxy.setPushCallback(receive);
        current.sendPushResponse(Buffer.from([0, 128, 255]), "notice");
        adapter.doResponse({iRequestId: 0, origin: {iVersion: 1, cPacketType: 0, iRet: 0, sResultDesc: "_reconnect_"}});
        assert.strictEqual(current._responded, false);
        assert.strictEqual(current.getRequestId(), 17);
        setImmediate(function () {
            current.sendPushResponse(Buffer.from("queued"), "notice");
            proxy.setPushCallback(null);
            current.sendPushResponse(Buffer.from("ignored"), "notice");
            setImmediate(function () {
                assert.deepStrictEqual(messages, [["0080ff", "notice"]]);
                done();
            });
        });
    });
});
