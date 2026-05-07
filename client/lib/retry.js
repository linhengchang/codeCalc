'use strict';

const { listPendingUploads, markUploadDelivered, markUploadRetry } = require('./store');
const { postJson } = require('./upload');

function retryPendingUploads(databasePath, serverUrl, limit, done) {
  const items = listPendingUploads(databasePath, limit || 20);
  if (items.length === 0) {
    done(null, { retried: 0, delivered: 0, failed: 0 });
    return;
  }

  let index = 0;
  let delivered = 0;
  let failed = 0;

  function next() {
    if (index >= items.length) {
      done(null, { retried: items.length, delivered, failed });
      return;
    }

    const item = items[index];
    index += 1;

    let payload;
    try {
      payload = JSON.parse(item.payloadJson);
    } catch (error) {
      markUploadRetry(databasePath, item.id, 'invalid payload json');
      failed += 1;
      next();
      return;
    }

    postJson(serverUrl, payload, (err, ok) => {
      if (ok) {
        markUploadDelivered(databasePath, item.id);
        delivered += 1;
      } else {
        markUploadRetry(databasePath, item.id, err ? err.message : 'upload failed');
        failed += 1;
      }
      next();
    });
  }

  next();
}

module.exports = {
  retryPendingUploads
};
