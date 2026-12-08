var assert = require("assert");
var Communicator = require("../../core/client/Communicator.js").Communicator;
var ObjectProxy = require("../../core/client/ObjectProxy.js").ObjectProxy;
var AdapterProxy = require("../../core/client/AdapterProxy.js").AdapterProxy;
var EndpointManager = require("../../core/client/EndpointManager.js").EndpointManager;
var TQueue = require("../../core/util/TQueue.js").TQueue;
var UDPTransceiver = require("../../core/client/Transceiver.js").UDPTransceiver;
var TarsCurrent = require("../../core/server/TarsCurrent.js").TarsCurrent;

describe("rpc lifecycle safeguards", function () {
    it("does not share ClientConfig between communicators", function () {
        var first = Communicator.New();
        first.setProperty("setdivision", "A.B.C");
        first.setProperty("enableset", "y");

        var second = Communicator.New();
        assert.strictEqual(second.ClientConfig.SetOpen, false);
        assert.strictEqual(second.ClientConfig.SetDivision, "NULL");
        first.destroy();
        second.destroy();
    });

    it("preserves explicitly configured falsey properties", function () {
        var communicator = Communicator.New();
        communicator.setProperty("timeout", 0);
        communicator.setProperty("enableset", "n");

        assert.strictEqual(communicator.getProperty("timeout", 30000), 0);
        assert.strictEqual(communicator.getProperty("enableset", "y"), "n");
        communicator.destroy();
    });

    it("uses sensitive failure detection defaults", function () {
        var worker = new ObjectProxy();
        assert.strictEqual(worker._checkTimeoutInfo.checkTimeoutInterval, 10000);
        assert.strictEqual(worker._checkTimeoutInfo.frequenceFailInvoke, 2);
        assert.strictEqual(worker._checkTimeoutInfo.minFrequenceFailTime, 0);
        assert.strictEqual(worker._checkTimeoutInfo.tryTimeInterval, 5000);
    });

    it("marks an adapter inactive immediately after a transport failure", function () {
        var closeCount = 0;
        var adapter = new AdapterProxy();
        adapter.worker = {
            _destroyed: false,
            _checkTimeoutInfo: {tryTimeInterval: 5000},
            doInvoke: function () {}
        };
        adapter._vTrans = [{close: function () { closeCount += 1; }}];

        adapter._onTransceiverFailure();

        assert.strictEqual(adapter._activeStatus, false);
        assert.strictEqual(closeCount, 1);
        assert.ok(adapter._nextRetryTime > 0);
    });

    it("returns unsent requests to the shared queue after transport failure", function () {
        var request = {request: {iRequestId: 42}};
        var worker = {
            _destroyed: false,
            _bRetryOnDestroy: false,
            _checkTimeoutInfo: {tryTimeInterval: 5000},
            pTimeoutQueue: new TQueue(),
            doInvoke: function () {}
        };
        var adapter = new AdapterProxy();
        adapter.worker = worker;
        adapter._vTrans = [{close: function () {}}];
        adapter._pTimeoutQueueN.push(request.request.iRequestId, request);

        adapter._onTransceiverFailure();

        assert.strictEqual(worker.pTimeoutQueue.pop(request.request.iRequestId, true), request);
    });

    it("blocks a node after two consecutive RPC failures", function () {
        var adapter = new AdapterProxy();
        adapter.worker = {
            _destroyed: false,
            _bSyncInvokeFinish: false,
            name: "Demo.Obj",
            _checkTimeoutInfo: {
                minTimeoutInvoke: 2,
                checkTimeoutInterval: 10000,
                frequenceFailInvoke: 2,
                minFrequenceFailTime: 0,
                radio: 0.5,
                tryTimeInterval: 5000,
                reconnectInterval: 10000
            }
        };
        adapter.endpoint = {toString: function () { return "127.0.0.1:10001"; }};
        adapter._vTrans = [];

        adapter.finishInvoke(-1, {request: {property: {}}});
        assert.strictEqual(adapter._activeStatus, true);
        adapter.finishInvoke(-1, {request: {property: {}}});

        assert.strictEqual(adapter._activeStatus, false);
    });

    it("skips an inactive adapter when another node is available", function () {
        var inactive = {checkActive: function () { return false; }};
        var active = {checkActive: function () { return true; }};
        var manager = Object.create(EndpointManager.prototype);
        manager._direct = true;
        manager._hash = 0;
        manager._adapters = [inactive, active];

        var selected = manager.selectAdapterProxy({request: {property: {}}});

        assert.strictEqual(selected, active);
    });

    it("closes an unconnected UDP transceiver safely", function () {
        assert.doesNotThrow(function () {
            new UDPTransceiver().close();
        });
    });

    it("does not send more than one response for a request", function () {
        var current = new TarsCurrent();
        var sends = 0;
        current._origin = {};
        current._adapter = {isTarsProtocol: function () { return false; }};
        current._transceiver = {send: function () { sends += 1; }};

        current.sendResponse("first");
        current.sendErrorResponse(-1, "second");

        assert.strictEqual(sends, 1);
    });
});
