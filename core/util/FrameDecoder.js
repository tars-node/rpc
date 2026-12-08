/**
 * Incremental decoder for a 4-byte big-endian length-prefixed frame.
 *
 * Chunks are retained until a complete frame is available, avoiding a
 * Buffer.concat on every small network read.
 */
var FrameDecoder = function (options) {
    options = options || {};
    this._chunks = [];
    this._bufferLength = 0;
    this._maxFrameLength = options.maxFrameLength || FrameDecoder.MAX_FRAME_LENGTH;
    this._onFrame = options.onFrame;
    this._onError = options.onError;
};

FrameDecoder.MAX_FRAME_LENGTH = 16 * 1024 * 1024;
module.exports.FrameDecoder = FrameDecoder;

FrameDecoder.prototype._readHeader = function () {
    if (this._chunks[0].length >= 4) {
        return this._chunks[0].readUInt32BE(0);
    }

    var header = Buffer.allocUnsafe(4);
    var offset = 0;
    for (var i = 0; i < this._chunks.length && offset < 4; i += 1) {
        var chunk = this._chunks[i];
        var length = Math.min(chunk.length, 4 - offset);
        chunk.copy(header, offset, 0, length);
        offset += length;
    }
    return header.readUInt32BE(0);
};

FrameDecoder.prototype._take = function (length) {
    var frame = Buffer.allocUnsafe(length);
    var offset = 0;

    while (offset < length) {
        var chunk = this._chunks[0];
        var copyLength = Math.min(chunk.length, length - offset);
        chunk.copy(frame, offset, 0, copyLength);
        offset += copyLength;

        if (copyLength === chunk.length) {
            this._chunks.shift();
        } else {
            this._chunks[0] = chunk.slice(copyLength);
        }
    }

    this._bufferLength -= length;
    return frame;
};

FrameDecoder.prototype._fail = function (error) {
    this.reset();
    if (this._onError) {
        this._onError(error);
    }
};

FrameDecoder.prototype.feed = function (data) {
    if (!Buffer.isBuffer(data)) {
        data = Buffer.from(data);
    }
    if (data.length === 0) {
        return;
    }

    this._chunks.push(data);
    this._bufferLength += data.length;

    while (this._bufferLength >= 4) {
        var frameLength;
        try {
            frameLength = this._readHeader();
        } catch (error) {
            this._fail(error);
            return;
        }

        if (frameLength < 4 || frameLength > this._maxFrameLength) {
            this._fail(new Error("invalid frame length: " + frameLength));
            return;
        }
        if (this._bufferLength < frameLength) {
            return;
        }

        var frame = this._take(frameLength);
        try {
            this._onFrame(frame.slice(4));
        } catch (error) {
            this._fail(error);
            return;
        }
    }
};

FrameDecoder.prototype.reset = function () {
    this._chunks = [];
    this._bufferLength = 0;
};
