# نقل عيادة لسيرفر خاص بيها (Hostinger VPS)

الشكل بعد النقل:

```
clinic.example.com  ← سيرفر Hostinger (KVM 1)
   ├─ web    : الواجهة + شهادة HTTPS (Caddy)
   ├─ api    : نفس كود Eyadix
   └─ mongo  : قاعدة بيانات العيادة لوحدها (مش مفتوحة على النت)
```

- باقي العيادات تفضل على eyadix.app زي ما هي.
- السيرفر الجديد بيتحدث تلقائيًا بنفس الكود، بعد ما الـ CI يعدّي على main.
- النقل نفسه **نسخ**: بيانات العيادة على Atlas مبتتمسحش ليلة النقل. لو حصلت مشكلة نرجع للقديم في دقيقة.

> في الأوامر تحت، `clinic.example.com` هو عنوان العيادة الجديد، و`hamza-clinic` هو عنوان العيادة على eyadix.app.

---

## 1) شراء السيرفر

1. من Hostinger: **VPS → KVM 1**.
2. نظام التشغيل: **Ubuntu 24.04** (بدون لوحة تحكم).
3. المكان: أقرب داتا سنتر لأوروبا (فرانكفورت أو هولندا).
4. اكتب باسورد root قوي واحفظه عندك. **متبعتهوش في أي شات.**
5. خد الـ IP بتاع السيرفر من صفحة الـ VPS.

## 2) الدومين

في إعدادات الـ DNS، اعمل سجل:

| النوع | الاسم | القيمة |
|---|---|---|
| A | `clinic` (أو أي اسم) | IP السيرفر |

- لو الدومين على Cloudflare، خلّي السحابة **رمادي (DNS only)**، علشان السيرفر يطلع شهادة HTTPS بنفسه.
- **متلمسيش سجل `api`** بتاع eyadix.app.

## 3) تجهيز السيرفر (مرة واحدة)

ادخلي على السيرفر من الترمينال:

```bash
ssh root@SERVER_IP
```

حدّثي السيرفر، ونزّلي Docker، واعملي مستخدم اسمه `deploy`:

```bash
apt update && apt -y upgrade && apt -y install git ufw unattended-upgrades rclone
curl -fsSL https://get.docker.com | sh
adduser --disabled-password --gecos "" deploy
usermod -aG docker deploy
mkdir -p /home/deploy/.ssh && cp ~/.ssh/authorized_keys /home/deploy/.ssh/ 2>/dev/null; chown -R deploy:deploy /home/deploy/.ssh
```

الجدار الناري: يفتح بس SSH والويب.

```bash
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
```

من هنا ورايح اشتغلي بالمستخدم `deploy`:

```bash
su - deploy
```

## 4) سحب الكود

المستودع خاص، فهنعمل مفتاح قراءة بس للسيرفر:

```bash
ssh-keygen -t ed25519 -N "" -f ~/.ssh/github_deploy
cat ~/.ssh/github_deploy.pub
```

- انسخي السطر اللي طلع.
- في GitHub: المستودع → **Settings → Deploy keys → Add deploy key**.
- الصقيه، وسيبي **Allow write access** مقفولة.

```bash
printf 'Host github.com\n  IdentityFile ~/.ssh/github_deploy\n' >> ~/.ssh/config
git clone git@github.com:Kholoud93/ClinicFlow.git ~/ClinicFlow
cd ~/ClinicFlow/deploy/hostinger
```

## 5) الإعدادات (.env)

```bash
cp .env.example .env && chmod 600 .env
openssl rand -hex 24    # ده باسورد قاعدة البيانات
nano .env
```

| المتغير | تملّيه بإيه |
|---|---|
| `DOMAIN` | `clinic.example.com` |
| `MONGO_PASSWORD` | الناتج بتاع `openssl rand -hex 24` |
| `JWT_SECRET` | **نفس القيمة** اللي على Render (Environment). |
| `TWO_FACTOR_KEY` | نفس قيمة Render. لو فاضية هناك، سيبيها فاضية هنا. |
| `RESEND_API_KEY` و`MAIL_FROM` | نفس قيم Render |

- `JWT_SECRET` لازم يبقى هو هو، علشان اللي مفعّل التحقق بخطوتين يفضل شغال.
- اكتبي القيم دي على السيرفر بإيدك. **متتبعتش في أي شات.**

## 6) التشغيل لأول مرة

```bash
mkdir -p transfer && sudo chown 1000:1000 transfer
docker compose up -d --build
docker compose ps
```

- البناء أول مرة بياخد كام دقيقة.
- لما `api` يبقى `healthy`، افتحي `https://clinic.example.com/api/v1/health` في المتصفح. لازم يرجع `ok`.

## 7) بروفة بعيادة الديمو (قبل يوم النقل)

1. في Atlas: **Network Access → Add IP Address**، وضيفي IP السيرفر.
   - إضافة بس. **متمسحيش أي عنوان موجود.**
2. هاتي رابط Atlas (قيمة `MONGODB_URI` على Render).
3. على السيرفر، الصقيه في الأمر ده. مش هيظهر على الشاشة، ومش هيتسجل في الـ history:

```bash
read -rs SOURCE_MONGODB_URI && export SOURCE_MONGODB_URI
```

4. صدّري عيادة الديمو (قراءة بس من Atlas)، واتأكدي إن الملف سليم، وبعدين استورديه:

```bash
docker compose run --rm -e SOURCE_MONGODB_URI api node src/scripts/move-clinic.js export eyadix-clinics /transfer/rehearsal.ndjson.gz
docker compose run --rm api node src/scripts/move-clinic.js check /transfer/rehearsal.ndjson.gz
docker compose run --rm api node src/scripts/move-clinic.js import /transfer/rehearsal.ndjson.gz --activate
```

5. ادخلي على `https://clinic.example.com` بحساب الديمو، واتأكدي من:
   - المرضى
   - المواعيد
   - الفواتير
   - الملفات المرفوعة
   - اللوجو
6. امسحي البروفة، علشان السيرفر يبقى فاضي ليوم النقل:

```bash
. <(grep -E '^MONGO_(USER|PASSWORD)=' .env)
docker compose exec mongo mongosh -u "$MONGO_USER" -p "$MONGO_PASSWORD" --authenticationDatabase admin --quiet --eval 'db.getSiblingDB("clinicflow").dropDatabase()'
docker compose restart api
rm transfer/rehearsal.ndjson.gz
```

## 8) النسخ الاحتياطي

نسخة كل ليلة، والسيرفر بيحتفظ بآخر 14 يوم:

```bash
chmod +x backup.sh restore.sh
./backup.sh
crontab -e
```

ضيفي السطر ده في آخر الملف:

```
17 3 * * * /home/deploy/ClinicFlow/deploy/hostinger/backup.sh >> /home/deploy/backup.log 2>&1
```

- **نسخة بره السيرفر (مهمة جدًا):**
  - اربطي Google Drive بالأمر `rclone config`. اختاري `drive` واسم الريموت `gdrive`.
  - اكتبي في `.env`: `BACKUP_REMOTE=gdrive:clinic-backups`.
- **جرّبي الاسترجاع مرة** وقت البروفة: `./restore.sh backups/clinicflow-YYYY-MM-DD.archive.gz`.
- Hostinger كمان عندها snapshots أسبوعية للـ VPS. سيبيها شغالة.

## 8.5) إيميل حالة السيرفر

- **كل سبت:** إيميل بحالة السيرفر: النسخ الاحتياطية، والمساحة، والذاكرة، والخدمات، وعدد الحجوزات والفواتير في الأسبوع.
- **كل يوم:** فحص سريع، وبيبعت إيميل **بس لو في مشكلة**. مثلًا: مفيش نسخة احتياطية جديدة، أو المساحة عدّت 80%، أو خدمة واقفة، أو Ubuntu محتاج إعادة تشغيل.

1. اكتبي إيميلك في `.env`: `REPORT_EMAIL=you@example.com`، وبعدين `docker compose up -d`.
2. جرّبيه مرة بإيدك: `./server-report.sh`. لازم يوصلك إيميل.
3. ضيفي السطرين دول في `crontab -e`:

```
7 9 * * 6 /home/deploy/ClinicFlow/deploy/hostinger/server-report.sh >> /home/deploy/report.log 2>&1
47 9 * * * /home/deploy/ClinicFlow/deploy/hostinger/server-report.sh --only-problems >> /home/deploy/report.log 2>&1
```

> لو الإيميل عنوانه فيه ⚠️، افتحيه: هتلاقي المشكلة مكتوبة في أوله.
> لو السيرفر كله وقع، الإيميل ده مش هيتبعت. علشان كده UptimeRobot لسه مهم.

## 9) التحديث التلقائي

كل ما حاجة تتدمج في main ويعدّي الـ CI، السيرفر بيسحب الكود ويعيد البناء لوحده.

على السيرفر، اعملي مفتاح لـ GitHub Actions:

```bash
ssh-keygen -t ed25519 -N "" -f ~/.ssh/actions && cat ~/.ssh/actions.pub >> ~/.ssh/authorized_keys
ssh-keyscan -t ed25519 localhost 2>/dev/null | sed "s/^localhost/SERVER_IP/"
```

في GitHub: المستودع → **Settings → Secrets and variables → Actions**.

| النوع | الاسم | القيمة |
|---|---|---|
| Variable | `HOSTINGER_HOST` | IP السيرفر |
| Variable | `HOSTINGER_USER` | `deploy` |
| Secret | `HOSTINGER_SSH_KEY` | ناتج `cat ~/.ssh/actions` (المفتاح الخاص) |
| Secret | `HOSTINGER_KNOWN_HOSTS` | ناتج أمر `ssh-keyscan` اللي فوق |

- الحاجات دي بتتحط في GitHub بس. **متتبعتش في أي شات.**
- للتجربة: **Actions → Deploy to Hostinger → Run workflow**.

## 10) ليلة النقل (بعد قفل العيادة)

| الخطوة | إيه اللي بيحصل |
|---|---|
| 1 | بلّغي الموظفين بالمعاد، وبالعنوان الجديد. |
| 2 | على eyadix.app من لوحة الإدارة: **إيقاف** عيادة حمزة. كده محدش يضيف حاجة على النسخة القديمة. |
| 3 | التصدير والاستيراد (الأوامر تحت). |
| 4 | قارني الأرقام: كل رقم طلع في التصدير لازم يطلع زيه في الاستيراد. السكربت بيقف بخطأ لو في أي فرق. |
| 5 | ادخلي بحساب صاحب العيادة على العنوان الجديد، وراجعي: مريض فيه ملفات، مواعيد بكرة، الخزنة، آخر فاتورة. |

```bash
read -rs SOURCE_MONGODB_URI && export SOURCE_MONGODB_URI
docker compose run --rm -e SOURCE_MONGODB_URI api node src/scripts/move-clinic.js export hamza-clinic /transfer/hamza.ndjson.gz
docker compose run --rm api node src/scripts/move-clinic.js check /transfer/hamza.ndjson.gz
docker compose run --rm api node src/scripts/move-clinic.js import /transfer/hamza.ndjson.gz --activate
./backup.sh
```

**لو حاجة مش مظبوطة:** ارجعي على eyadix.app وشغّلي العيادة تاني. الشغل يكمل هناك عادي، وكل اللي اتعمل على السيرفر الجديد كان نسخة بس.

### بعد النقل

- **الموظفين:**
  - يدخلوا بنفس الإيميل والباسورد، على العنوان الجديد.
  - يثبّتوا التطبيق من العنوان الجديد.
  - يفعّلوا الإشعارات تاني.
- **رابط الحجز أونلاين** بقى على العنوان الجديد. لازم يتغير في:
  - صفحة فيسبوك
  - جوجل ماب
  - أي QR مطبوع
- **روابط الزيارة** اللي اتبعتت للمرضى قبل النقل كانت على eyadix.app، فمش هتفتح. الروابط الجديدة بتطلع بالعنوان الجديد.
- **النسخة القديمة على Atlas:** تفضل موقوفة أسبوع أو اتنين، وبعدها نمسحها.
  - التذكيرات مبتتبعتش لعيادة موقوفة، فمفيش رسايل مكررة.
- **ملف النقل** `transfer/hamza.ndjson.gz` فيه بيانات مرضى. احذفيه بعد أسبوع:

```bash
shred -u transfer/hamza.ndjson.gz
```

- **المراقبة:** ضيفي `https://clinic.example.com/api/v1/health` في UptimeRobot، علشان توصلك رسالة لو السيرفر وقع.

## ملاحظات

- **لو حد في العيادة كان أدمن للمنصة:** بيتنقل كحساب عادي. لو محتاجة لوحة الإدارة على السيرفر الجديد:

```bash
docker compose run --rm -e ADMIN_EMAIL=you@example.com api node src/scripts/create-admin.js
```

- **الناس اللي اسمها مذكور في السجلات بس** (موظف قديم، أو حد ساعد مرة) بيتنقل اسمهم علشان يفضل ظاهر، لكن حسابهم بيبقى **موقوف**.
- **السجلات:** `docker compose logs -f api`
- **إعادة التشغيل:** `docker compose restart`
- **التجديد:** خلي بالك من سعر تجديد Hostinger بعد العرض، وفعّلي التجديد التلقائي علشان السيرفر ميقفش.
