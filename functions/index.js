const functions = require('firebase-functions');
const admin = require('firebase-admin');
const fetch = require('node-fetch');
admin.initializeApp();
const db = admin.firestore();

/**
 * Gửi thông báo Push qua API của Expo
 */
async function sendExpoPushNotification(messages) {
  if (!messages || messages.length === 0) return;
  
  try {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    });
    console.log(`Successfully sent ${messages.length} notifications via Expo.`);
  } catch (error) {
    console.error('Error sending Expo push notifications:', error);
  }
}

/**
 * 1. Trigger Real-time & Actionable Notification
 * Lắng nghe sự kiện thêm mới hóa đơn (invoice) vào nhóm
 */
exports.onInvoiceCreated = functions.firestore
  .document('groups/{groupId}/invoices/{invoiceId}')
  .onCreate(async (snap, context) => {
    const invoice = snap.data();
    const { groupId, invoiceId } = context.params;
    
    // Giả sử invoice có trường 'sharedBy' là mảng userId những người phải trả tiền
    const debtors = invoice.sharedBy || [];
    const creditorId = invoice.paidBy;

    if (debtors.length === 0) return null;

    const messages = [];
    const batch = db.batch();

    for (const debtorId of debtors) {
      if (debtorId === creditorId) continue; // Không gửi thông báo cho chính người tạo

      // Lấy push token của người nợ
      const userSnap = await db.collection('users').doc(debtorId).get();
      const userData = userSnap.data();
      
      if (!userData) continue;

      const title = 'Yêu cầu thanh toán mới 💸';
      const body = `Bạn vừa được thêm vào một hóa đơn mới. Xác nhận ngay?`;
      
      // Lưu thông báo vào Firestore để hiển thị trong NotificationScreen
      const notifRef = db.collection('notifications').doc();
      batch.set(notifRef, {
        userId: debtorId,
        title,
        body,
        type: 'PAYMENT_CONFIRMATION',
        isRead: false,
        dataPayload: {
          invoiceId,
          groupId,
          actionType: 'REQUIRE_CONFIRM'
        },
        createdAt: admin.firestore.FieldValue.serverTimestamp()
      });

      // Nếu có push token, cấu hình Push Message
      if (userData.pushToken) {
        messages.push({
          to: userData.pushToken,
          sound: 'default',
          title,
          body,
          data: { invoiceId, groupId },
          categoryId: 'PAYMENT_CONFIRMATION', // Hiển thị Actionable Buttons (Xác nhận/Từ chối)
        });
      }
    }

    await batch.commit(); // Lưu notification vào DB
    await sendExpoPushNotification(messages); // Bắn Push
    
    return null;
});

// ---------------------------------------------------------------------------
// Payment Notification Cloud Function
// Triggered when a new payment document is created under groups/{groupId}/payments/{paymentId}
// Sends push notifications to all group members except the payer and records notifications in Firestore.
exports.onPaymentCreated = functions.firestore
  .document('groups/{groupId}/payments/{paymentId}')
  .onCreate(async (snap, context) => {
    const payment = snap.data();
    const { groupId, paymentId } = context.params;

    // Expected fields: amount (number), paidBy (userId), paidByName (string), sharedBy (array of userIds)
    const { amount, paidBy, paidByName, sharedBy, description } = payment;
    if (!paidBy || !Array.isArray(sharedBy) || sharedBy.length === 0) {
      console.warn('Payment missing required fields');
      return null;
    }

    const messages = [];
    const batch = db.batch();
    for (const debtorId of sharedBy) {
      if (debtorId === paidBy) continue; // Skip payer
      const userSnap = await db.collection('users').doc(debtorId).get();
      const userData = userSnap.data();
      if (!userData) continue;

      const title = 'Thanh toán mới';
      const body = `${paidByName || 'Một thành viên'} vừa thanh toán ${amount.toLocaleString()}đ trong nhóm`;

      // Firestore notification document for in‑app list
      const notifRef = db.collection('notifications').doc();
      batch.set(notifRef, {
        userId: debtorId,
        title,
        body,
        type: 'PAYMENT',
        isRead: false,
        dataPayload: { groupId, paymentId, amount },
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      if (userData.pushToken) {
        messages.push({
          to: userData.pushToken,
          sound: 'default',
          title,
          body,
          data: { groupId, paymentId, amount: amount.toString() },
          categoryId: 'PAYMENT',
        });
      }
    }

    await batch.commit();
    await sendExpoPushNotification(messages);
    return null;
  });
// ---------------------------------------------------------------------------


/**
 * 2. Scheduled Reminders - Cron Job (Weekly Digest)
 * Chạy tự động vào 20:00 tối Chủ Nhật hàng tuần theo múi giờ VN
 */
exports.weeklyDigest = functions.pubsub
  .schedule('0 20 * * 0')
  .timeZone('Asia/Ho_Chi_Minh')
  .onRun(async (context) => {
    try {
      const usersSnap = await db.collection('users').where('pushToken', '!=', null).get();
      
      const messages = [];
      const batch = db.batch();
      
      for (const doc of usersSnap.docs) {
        const userId = doc.id;
        const userData = doc.data();
        
        // Trong thực tế, bạn sẽ tính tổng nợ (Net Balance) của user này từ database
        // Ở đây giả định user có trường totalDebt
        const totalDebt = userData.totalDebt || 0;
        
        if (totalDebt < 0) {
          const title = 'Tổng hợp nợ tuần này 📊';
          const body = `Bạn đang nợ tổng cộng ${Math.abs(totalDebt).toLocaleString()}đ. Hãy thanh toán sớm nhé!`;
          
          // Lưu vào database
          const notifRef = db.collection('notifications').doc();
          batch.set(notifRef, {
            userId: userId,
            title,
            body,
            type: 'WEEKLY_DIGEST',
            isRead: false,
            createdAt: admin.firestore.FieldValue.serverTimestamp()
          });

          // Chuẩn bị Push
          messages.push({
            to: userData.pushToken,
            sound: 'default',
            title,
            body,
          });
        }
      }
      
      await batch.commit();
      await sendExpoPushNotification(messages);
      
      console.log('Weekly digest executed successfully');
      return null;
    } catch (error) {
      console.error('Error sending scheduled reminders:', error);
      return null;
    }
});
