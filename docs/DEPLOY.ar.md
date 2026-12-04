# دليل نشر Eyadix

الشكل النهائي:

```
app.example.com   ← الواجهة (Cloudflare Workers)
api.example.com   ← الخادم (Render، منطقة Frankfurt)
                     ↓
                  قاعدة البيانات (MongoDB Atlas، منطقة Frankfurt)
```

> **تحذير:** لا تشغّل `npm run seed` على قاعدة البيانات الحقيقية أبدًا، لأنه يمسح كل البيانات. لهذا يرفض العمل عندما يكون `NODE_ENV=production`.

---

## 1) قاعدة البيانات: MongoDB Atlas

1. أنشئ حسابًا على [MongoDB Atlas](https://www.mongodb.com/atlas)، ثم أنشئ Cluster في منطقة **Frankfurt (eu-central-1)**.
   - **للتجربة:** M0 المجاني.
   - **مع عيادات حقيقية:** Flex أو M10، وفيهما نسخ احتياطي تلقائي.
2. من **Database Access** أنشئ مستخدمًا بكلمة مرور قوية، وصلاحية `readWrite` على قاعدة `clinicflow` فقط.
3. من **Network Access**:
   - أضف عناوين Render الخارجة (تجدها في صفحة الخدمة على Render، تبويب **Connect → Outbound**).
   - استخدم `0.0.0.0/0` فقط مؤقتًا وأنت تجرب.
4. انسخ رابط الاتصال من **Connect → Drivers**:
   ```
   mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/clinicflow?retryWrites=true&w=majority
   ```

## 2) الخادم: Render

1. على [Render](https://render.com) اختر **New → Blueprint** واربط مستودع GitHub. سيقرأ ملف `render.yaml` تلقائيًا.
2. أدخل القيم المطلوبة:

| المتغير | القيمة |
|---|---|
| `MONGODB_URI` | رابط Atlas من الخطوة السابقة |
| `CLIENT_ORIGIN` | `https://app.example.com` |
| `APP_URL` | `https://app.example.com` (تُستخدم في روابط الإيميلات) |
| `RESEND_API_KEY` | مفتاح Resend (يُفضَّل، لأن خطة Render المجانية تقفل منافذ SMTP) |
| `SMTP_HOST` / `SMTP_USER` / `SMTP_PASSWORD` / `MAIL_FROM` | من مزوّد الإيميل (مثل Brevo أو Resend) |

   `JWT_SECRET` يُنشأ تلقائيًا، و`TRUST_PROXY=1` مضبوط في الملف.
3. بعد أول نشر افتح `https://<اسم-الخدمة>.onrender.com/api/v1/health`. يجب أن يظهر أن قاعدة البيانات `connected`.
4. من **Settings → Custom Domains** أضف `api.example.com`، وأضف سجل CNAME الذي يطلبه Render عند مزوّد الدومين.

> **لماذا Starter وليس الخطة المجانية؟** الخطة المجانية "تنام" عند عدم الاستخدام، فتتأخر أول صفحة حوالي دقيقة، وتتوقف تذكيرات المواعيد لأنها تعمل داخل الخادم كل 10 دقائق.

## 3) أول حساب أدمن

من تبويب **Shell** في خدمة Render:

```bash
ADMIN_EMAIL=you@example.com ADMIN_NAME="اسمك" ADMIN_PHONE=01000000000 npm run create-admin
```

- يطبع السكريبت كلمة مرور مؤقتة مرة واحدة. غيّرها بعد أول دخول.
- لا يمسح أي بيانات.
- إذا كان الإيميل مسجلًا من قبل، يتحوّل الحساب إلى أدمن. ولو `ADMIN_PASSWORD` مكتوبة، تتبدل كلمة المرور بها.

بعدها ادخل على الموقع، ومن **لوحة الأدمن** أنشئ عيادة لكل عميل مع حساب المالك الخاص بها.

## 4) الواجهة: Cloudflare Workers

1. على Cloudflare اختر **Compute → Workers & Pages → Create → Import a repository**، واختر المستودع نفسه.
2. الإعدادات:
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
   - عنوان الخادم مكتوب في ملف `.env.production` (`VITE_API_URL`). عدّله لو تغيّر رابط Render أو أضفت دومين.
3. ملف `wrangler.jsonc` في جذر المستودع يحدد اسم الـ Worker ومجلد `dist`. ويجعل روابط مثل `/book/...` و`/q/...` و`/app/...` تفتح مباشرة.
4. من **Settings → Domains & Routes** أضف `app.example.com`.

> **مهم:** `VITE_API_URL` يُقرأ وقت البناء، فأي تعديل فيه يحتاج commit جديدًا أو **Retry build**.

## 5) النسخ الاحتياطي

- **Atlas (Flex/M10):** فعّل **Backup** من صفحة الـ Cluster، وجرّب الاستعادة مرة واحدة على الأقل.
- **نسخة إضافية عند مزوّد آخر:** شغّل `backend/scripts/backup.sh` يوميًا من cron على أي جهاز عليه أدوات MongoDB (`mongodump`)، والتعليمات داخل الملف.
- هذه بيانات صحية حساسة: احفظ النسخ مشفّرة، ولا ترسلها عبر واتساب أو بريد عادي.

## 6) بعد النشر

- [ ] **[UptimeRobot](https://uptimerobot.com) (مجاني):** راقب `https://api.example.com/api/v1/health` ليصلك تنبيه إذا توقف الخادم.
- [ ] **الإيميلات:** جرّب "نسيت كلمة المرور" وتذكير موعد، وتأكد أنهما يصلان.
- [ ] **ملف تجريبي:** استورد قائمة مرضى صغيرة واحذفها، قبل استيراد بيانات عميل حقيقي.
- [ ] **الاختبارات:** يجب أن تكون خضراء في GitHub (تبويب **Actions**) قبل كل نشر.
- [ ] **القانون:** راجع قانون حماية البيانات الشخصية رقم 151 لسنة 2020 مع محامٍ. البيانات الصحية "حساسة"، ونقلها خارج مصر له شروط.

## التكلفة التقريبية

| البند | شهريًا |
|---|---|
| Render Starter | ‎$7 |
| MongoDB Atlas | M0 مجانًا للتجربة، وFlex من حوالي ‎$8 إلى ‎$30 حسب الاستخدام |
| Cloudflare Workers (ملفات ثابتة) | مجانًا |
| الدومين | حوالي ‎$10–15 في السنة |
| الإيميل (Brevo/Resend) | مجانًا في البداية |
