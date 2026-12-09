# RAYAN IMAGING
## سند جامع معماری فنی و مشخصات توسعه نرم‌افزار
**Technical Architecture & Software Development Specification**

**نسخه:** ۱.۱ — اصلاحیه معماری دریافت تصاویر در Edge با Orthanc  
**تاریخ:** ۹ دسامبر ۲۰۲۶  
**دامنه:** شبکه چندمرکزی تصویربرداری پزشکی  
**الگوی استقرار:** Central Cloud + Local Edge

> وضعیت سند: نسخه ۱.۱؛ این نسخه جایگزین نسخه ۱.۰ برای توسعه‌های بعدی است. تغییرات کلیدی بعدی باید از مسیر کنترل تغییرات ثبت و تصویب شوند.


| مشخصه | مقدار |
| --- | --- |
| شناسه سند | RAYAN-ARCH-001 |
| نسخه | 1.0 — مبنای پیشنهادی توسعه |
| تاریخ تدوین | ۶ دسامبر ۲۰۲۶ |
| دامنه | شبکه چندمرکزی تصویربرداری پزشکی |
| الگوی استقرار | Central Cloud + Local Edge |
| مدل داده | پایگاه عملیاتی مرکزی و پایگاه عملیاتی محلی هر مرکز |
| مخاطب | معمار نرم‌افزار، Backend، Frontend، DBA، DevOps، Integration و QA |

وضعیت سند: نسخه ۱.۱؛ اصلاحیه معماری دریافت تصاویر در Edge با Orthanc. این نسخه جایگزین نسخه ۱.۰ برای توسعه‌های بعدی است؛ تغییرات کلیدی بعدی باید از مسیر کنترل تغییرات ثبت و تصویب شوند.

## ۱. هدف، دامنه و اصول طراحی

هدف این سند ایجاد یک مرجع واحد و قابل اجرا برای طراحی پایگاه داده، قراردادهای API، گردش کار ماژول‌ها، امنیت، ارتباط Cloud و Edge، آزمون و استقرار Rayan Imaging است. این سند مشخصات سطح طراحی را تعیین می‌کند؛ جزئیات نهایی وابسته به نیازمندی‌های عملیاتی مراکز، قوانین محل بهره‌برداری، ظرفیت زیرساخت و ارزیابی امنیتی است.

### ۱-۱. اهداف محصول

ارائه درگاه واحد برای جست‌وجو و رزرو خدمات تصویربرداری در چند مرکز.
حفظ استقلال عملیاتی هر مرکز برای پذیرش، اجرای تصویربرداری و کار در زمان قطعی ارتباط.
نگهداری تصاویر DICOM در PACS محلی مرکز و ارائه دسترسی کنترل‌شده از راه دور.
مدیریت یکپارچه کاربران، مراکز، خدمات، ظرفیت، گزارش‌ها، پایش و ممیزی.
فراهم‌کردن مسیر استاندارد و قابل ممیزی برای تبادل داده با HIS، سامانه‌های بیرونی و MAIC.
طراحی افزایشی؛ شروع با Modular Monolith و امکان جداسازی سرویس‌ها در صورت اثبات نیاز.

### ۱-۲. اصول غیرقابل نقض

مرز امنیتی هر مرکز مستقل است؛ دسترسی شبکه‌ای به معنای دسترسی آزاد به داده بالینی نیست.
Cloud مرجع رزرو شبکه‌ای و مدیریت سازمانی است؛ Edge مرجع عملیات محلی و صف کار مرکز است.
تصویر پزشکی در Cloud کپی دائمی نمی‌شود مگر با سیاست، رضایت/مجوز و هدف مشخص و ثبت‌شده.
تمام عملیات حساس دارای شناسه همبستگی، کاربر/عامل اجراکننده، زمان و رویداد Audit هستند.
هیچ API نباید صرفاً به شناسه ارسالی کلاینت برای تعیین مجوز اعتماد کند.
در همگام‌سازی، پیام تکراری باید بدون ایجاد رکورد تکراری پردازش شود (Idempotency).

### ۱-۳. خارج از دامنه نسخه پایه

تشخیص خودکار بالینی یا تصمیم‌گیری مستقل درباره درمان.
جایگزینی کامل HIS، سیستم مالی یا سامانه بیمه مگر از طریق پروژه یکپارچه‌سازی جداگانه.
تضمین انطباق قانونی در همه کشورها؛ انطباق باید برای حوزه قضایی محل استقرار ارزیابی شود.
انتقال اجباری کل آرشیو تصاویر به Cloud.

## ۲. معماری کلان و مرزبندی اجزا

معماری از دو سطح اجرایی تشکیل می‌شود: Central Cloud برای هماهنگی شبکه و Local Edge برای عملیات مرکز. هر مرکز یک Site مستقل با شناسه یکتا دارد. ارتباطات از کانال خروجی آغازشده از Edge به Cloud برقرار می‌شوند تا نیاز به بازکردن دسترسی ورودی عمومی به شبکه داخلی مرکز کاهش یابد.

| دامنه | اجزای اصلی | مسئولیت |
| --- | --- | --- |
| Central Cloud | API Gateway، Identity، Tenant/Site، Booking، Capacity، Directory، Reporting، Audit، Notification، Integration | مدیریت شبکه، رزرو، هویت، تنظیمات و تجمیع فراداده مجاز |
| Local Edge | Edge Agent، Local API، Local DB، RIS، Worklist Adapter، DICOM Gateway، PACS Connector، Sync Worker | پذیرش، صف کار، عملیات محلی، دریافت DICOM، صف آفلاین و همگام‌سازی |
| Modality Layer | CT، MRI، DR/CR، US، MG و دستگاه‌های دیگر | تولید تصاویر و ارسال/دریافت اطلاعات با استانداردهای پشتیبانی‌شده |
| Viewer & Reporting | Web Viewer، Reporting UI، Report Service | نمایش مطالعه و مدیریت چرخه گزارش |
| MAIC Gateway | De-identification، Research Approval، Dataset Registry، AI Job Adapter | استفاده پژوهشی/تحلیلی کنترل‌شده از داده‌های مجاز |


### ۲-۱. نمای منطقی

```text
[Patient / Referrer / Center Staff]
|
```
HTTPS + OIDC
```text
|
[Cloud API Gateway]
|
```
+------------+-------------+----------------+
```text
|            |             |                |
[Identity] [Booking] [Network Directory] [Audit]
|            |             |                |
```
+------------+-------------+----------------+
```text
|
[Cloud Integration API]
||
```
Outbound mTLS Channel
```text
||
[Site Edge Agent]
|
```
+------------+-------------------------------+
```text
|            |             |                 |
[Local RIS] [Local DB] [Orthanc DICOM Server] [Edge Sync Queue]
|
[Orthanc DICOM Archive / PACS Layer]
|
[CT / MRI / DR-CR / US / MG Modalities]
```
Cloud MAIC Gateway <-- approved, minimized/de-identified data --> Edge/Cloud

### ۲-۲. سرویس گیرنده محلی Orthanc و زنجیره دریافت تصاویر

در هر مرکز تصویربرداری، Orthanc به‌عنوان سرویس‌دهنده محلی DICOM و هسته دریافت/آرشیو تصاویر در لایه Edge مستقر می‌شود. Orthanc نقش مقصد DICOM دستگاه‌های تصویربرداری را دارد؛ تصاویر تولیدشده در Modalities از طریق شبکه داخلی مرکز به Orthanc ارسال و در مخزن فایل محلی آن نگهداری می‌شوند. این سرویس، مرز اصلی ورود داده تصویری به سامانه Rayan Imaging است و با RIS محلی، Edge Agent و سرویس‌های نمایش/گزارش یکپارچه می‌شود.
وظایف و مسئولیت‌های Orthanc:
دریافت تصاویر و اشیای DICOM از دستگاه‌های CT، MRI، DR/CR، US، MG و سایر تجهیزات سازگار از طریق DICOM C-STORE (SCP).
ارائه سرویس DICOM شبکه‌ای برای جست‌وجو/بازیابی و تبادل کنترل‌شده؛ فعال‌سازی DICOMweb مانند QIDO-RS، WADO-RS و STOW-RS در صورت نیاز معماری و پشتیبانی نسخه نصب‌شده.
ذخیره‌سازی محلی فایل‌های DICOM در مسیر پایدار و تحت مدیریت Orthanc؛ پایگاه داده Orthanc برای ایندکس و فراداده به‌کار می‌رود و Pixel Data در PostgreSQL عملیاتی Rayan ذخیره نمی‌شود.
ثبت و بازیابی شناسه‌های استاندارد StudyInstanceUID، SeriesInstanceUID و SOPInstanceUID و فراهم‌کردن مرجع مطالعه برای RIS و Viewer.
امکان اتصال به Modality Worklist (MWL) و دریافت MPPS از طریق سرویس/پلاگین یا سامانه واسط سازگار؛ این قابلیت‌ها باید جداگانه پیکربندی و با هر دستگاه آزمون شوند و نباید بدون پیاده‌سازی واقعی مفروض گرفته شوند.
تغذیه گردش‌کار RIS محلی و به‌روزرسانی وضعیت مطالعه از طریق رویداد/وب‌هوک یا پایش امن Orthanc؛ Edge Agent فراداده و رویدادهای مجاز را در صف Outbox قرار می‌دهد.
پشتیبانی از دسترسی محلی Viewer و سرویس‌های مجاز مرکز، با کنترل دسترسی و ثبت Audit؛ دسترسی مستقیم عمومی به پورت DICOM یا API مدیریتی Orthanc ممنوع است.
جریان دریافت تصویر در هر مرکز:
```text
[CT / MRI / DR-CR / US / MG] → DICOM C-STORE → [Orthanc محلی] → [مخزن فایل DICOM + Index] → [RIS / Viewer / Reporting]
[Orthanc Events / Metadata] → [Edge Agent Outbox] → mTLS → [Cloud Integration API]؛ در حالت پیش‌فرض فقط فراداده و رویدادهای مجاز همگام می‌شوند و انتقال خود فایل تصویر به Cloud تابع سیاست، مجوز و هدف مشخص است.
```
تفکیک مسئولیت: Orthanc مسئول دریافت DICOM، مدیریت آرشیو محلی و ارائه رابط‌های استاندارد DICOM است؛ RIS مسئول پذیرش، گردش‌کار و وضعیت خدمت/گزارش است؛ Edge Agent مسئول صف‌بندی، تبادل رویداد و همگام‌سازی با Cloud است. Orthanc به‌تنهایی جایگزین کامل RIS یا همه قابلیت‌های یک PACS سازمانی نیست و سطح HA، پشتیبان‌گیری، بازیابی بحران، رمزنگاری مخزن و ظرفیت ذخیره‌سازی باید در طراحی زیرساخت هر مرکز تعیین شود.

### ۲-۳. الگوی استقرار نرم‌افزار

فاز نخست: Modular Monolith برای API مرکزی، با مرزبندی ماژول‌ها و تراکنش‌های محلی مشخص.
پردازش‌های ناهمگام: Worker مستقل برای اعلان، همگام‌سازی، Import DICOM و گزارش‌گیری سنگین.
Edge: یک بسته قابل نصب و به‌روزرسانی مستقل برای هر مرکز؛ وابستگی عملیاتی به Cloud حداقلی باشد.
پایگاه داده مرکزی و محلی از نظر فیزیکی جدا هستند؛ همگام‌سازی از طریق قرارداد رویداد/API انجام می‌شود، نه replication خام دیتابیس.
فایل‌های DICOM در Object/File Storage محلی مدیریت می‌شوند؛ دیتابیس فقط فراداده و ارجاع ذخیره‌سازی را نگه می‌دارد.

## ۳. معماری پایگاه داده

پیشنهاد پایه PostgreSQL برای داده‌های تراکنشی است. داده‌های DICOM Pixel Data در PostgreSQL ذخیره نمی‌شوند. دیتابیس شامل فراداده، شناسه‌ها، وضعیت گردش کار، دسترسی‌ها، صف همگام‌سازی و Audit است. داده‌های حجیم در PACS یا Object Storage سازگار با نیازهای DICOM نگهداری می‌شوند.

### ۳-۱. تفکیک پایگاه‌ها


| پایگاه | محتوا | مالک داده |
| --- | --- | --- |
| Cloud Core DB | Tenant، Site، کاربران شبکه، کاتالوگ خدمات، ظرفیت تجمیعی، رزروها، سیاست‌ها، Sync Registry، Audit مرکزی | سرویس مرکزی |
| Site Local DB | پذیرش، سفارش محلی، Worklist Cache، وضعیت اجرای مطالعه، صف آفلاین، نگاشت بیمار محلی، رویدادهای خروجی | مرکز تصویربرداری |
| PACS Metadata DB | Study/Series/Instance metadata، وضعیت آرشیو، ارجاع فایل/آبجکت، checksum و وضعیت انتقال | PACS محلی |
| Analytics Store (اختیاری) | داده تجمیعی کمینه‌سازی‌شده برای گزارش مدیریتی و تحلیل | سرویس تحلیل |


### ۳-۲. قواعد طراحی داده

کلید اصلی جداول: UUID؛ شناسه‌های قابل نمایش به کاربر از کلید داخلی جدا باشند.
در تمام جداول چندمرکزی، site_id و در صورت نیاز tenant_id اجباری است.
برای زمان‌ها از timestamptz و ذخیره UTC استفاده شود؛ نمایش زمان محلی بر اساس تنظیم مرکز باشد.
کدهای وضعیت به‌صورت enum کنترل‌شده یا جدول مرجع نسخه‌پذیر تعریف شوند.
برای داده‌های بالینی، حذف فیزیکی محدود شود؛ اصلاحات حساس با تاریخچه و Audit ثبت شوند.
ایندکس‌های ترکیبی بر اساس site_id، تاریخ، status و کلیدهای جست‌وجوی پرتکرار طراحی شوند.
شناسه‌های DICOM مانند StudyInstanceUID، SeriesInstanceUID و SOPInstanceUID با محدودیت یکتا ذخیره شوند.
اطلاعات شناسایی بیمار در لاگ‌های فنی، پیام خطا و ابزارهای تحلیل درج نشود.

### ۳-۳. جداول اصلی Cloud


| جدول | ستون‌های کلیدی پیشنهادی | توضیح |
| --- | --- | --- |
| tenants | id, code, name, status, created_at | مالک/سازمان شبکه |
| sites | id, tenant_id, code, name, timezone, status, edge_id | مرکز تصویربرداری |
| users | id, subject_id, username, status, created_at | هویت داخلی؛ رمز عبور در Identity Provider |
| memberships | id, user_id, tenant_id, site_id, status | عضویت کاربر در سازمان/مرکز |
| roles | id, code, name | نقش‌های تعریف‌شده |
| permissions | id, code, description | مجوزهای اتمی |
| role_permissions | role_id, permission_id | نگاشت نقش و مجوز |
| user_roles | user_id, role_id, site_id | نقش کاربر در محدوده مشخص |
| service_catalog | id, code, name, modality, duration_min, active | خدمات قابل رزرو |
| site_services | site_id, service_id, price_code, enabled | خدمات فعال هر مرکز |
| modalities | id, site_id, code, modality_type, ae_title, status | دستگاه تصویربرداری |
| capacity_slots | id, site_id, modality_id, service_id, starts_at, ends_at, capacity, reserved | ظرفیت قابل رزرو |
| bookings | id, tenant_id, site_id, patient_ref, service_id, slot_id, status, idempotency_key | رزرو شبکه‌ای |
| booking_events | id, booking_id, event_type, actor_id, occurred_at, payload | تاریخچه رزرو |
| edge_nodes | id, site_id, node_code, cert_serial, last_seen_at, status | ثبت عامل Edge |
| sync_batches | id, edge_id, batch_id, received_at, status, checksum | بسته همگام‌سازی |
| audit_events | id, tenant_id, site_id, actor, action, resource_type, resource_id, occurred_at | ممیزی مرکزی |


### ۳-۴. جداول اصلی Edge / RIS


| جدول | ستون‌های کلیدی پیشنهادی | توضیح |
| --- | --- | --- |
| local_patients | id, site_id, local_mrn, identity_hash, demographics_ref | هویت محلی بیمار؛ حداقل‌سازی اطلاعات |
| local_encounters | id, patient_id, encounter_no, arrived_at, status | مراجعه/پذیرش |
| orders | id, encounter_id, accession_number, service_id, priority, status, referring_provider_id | درخواست تصویربرداری |
| order_procedures | id, order_id, procedure_code, body_part, laterality | جزئیات اقدام |
| worklist_items | id, order_id, modality_id, scheduled_at, status | صف کار دستگاه |
| imaging_studies | id, order_id, study_instance_uid, study_date, modality, status | نگاشت سفارش به مطالعه DICOM |
| dicom_series | id, study_id, series_instance_uid, series_number, modality | سری‌های مطالعه |
| dicom_instances | id, series_id, sop_instance_uid, transfer_syntax, object_key, checksum, size_bytes | فراداده نمونه DICOM |
| reports | id, study_id, author_id, status, version, content, signed_at | گزارش تصویربرداری |
| report_versions | id, report_id, version, content, author_id, created_at | تاریخچه گزارش |
| sync_outbox | id, event_id, aggregate_type, aggregate_id, payload, created_at, sent_at, retry_count | الگوی Transactional Outbox |
| sync_inbox | id, event_id, source_edge_id, received_at, processed_at, result | جلوگیری از پردازش تکراری |
| local_audit_events | id, actor_id, action, resource_type, resource_id, occurred_at, correlation_id | ممیزی محلی |


### ۳-۵. قیود و ایندکس‌های ضروری

```text
-- نمونه مفهومی؛ نام و نوع ستون‌ها در migration نهایی تثبیت شود.
CREATE UNIQUE INDEX uq_sites_tenant_code
ON sites(tenant_id, code);
CREATE UNIQUE INDEX uq_booking_idempotency
ON bookings(site_id, idempotency_key);
CREATE INDEX ix_bookings_site_start_status
ON bookings(site_id, starts_at, status);
CREATE UNIQUE INDEX uq_capacity_slot
ON capacity_slots(site_id, modality_id, starts_at, ends_at);
CREATE UNIQUE INDEX uq_study_uid
ON imaging_studies(study_instance_uid);
CREATE UNIQUE INDEX uq_sop_instance_uid
ON dicom_instances(sop_instance_uid);
CREATE UNIQUE INDEX uq_sync_inbox_event
ON sync_inbox(event_id);
```
نکته اجرایی: جلوگیری از رزرو بیش از ظرفیت باید در یک تراکنش دیتابیس و با قفل‌گذاری/به‌روزرسانی شرطی انجام شود. بررسی ظرفیت در لایه UI یا صرفاً خواندن تعداد رزروها کافی نیست.

## ۴. مدل ERD و روابط داده

ERD زیر نمای مفهومی هسته Cloud و Edge را نشان می‌دهد. برای جلوگیری از coupling بین دیتابیس مرکزی و محلی، ارتباطات بین این دو با شناسه‌های مرجع و رویدادهای همگام‌سازی برقرار می‌شود.

### ۴-۱. ERD شبکه، کاربران و نوبت‌دهی

```text
erDiagram
TENANTS ||--o{ SITES : owns
TENANTS ||--o{ MEMBERSHIPS : has
USERS ||--o{ MEMBERSHIPS : joins
USERS ||--o{ USER_ROLES : assigned
ROLES ||--o{ USER_ROLES : grants
ROLES ||--o{ ROLE_PERMISSIONS : contains
PERMISSIONS ||--o{ ROLE_PERMISSIONS : maps
SITES ||--o{ MODALITIES : operates
SITES ||--o{ SITE_SERVICES : offers
SERVICE_CATALOG ||--o{ SITE_SERVICES : listed
MODALITIES ||--o{ CAPACITY_SLOTS : schedules
SERVICE_CATALOG ||--o{ CAPACITY_SLOTS : uses
SITES ||--o{ BOOKINGS : receives
CAPACITY_SLOTS ||--o{ BOOKINGS : reserves
BOOKINGS ||--o{ BOOKING_EVENTS : records
SITES ||--o{ EDGE_NODES : has
EDGE_NODES ||--o{ SYNC_BATCHES : sends
```

### ۴-۲. ERD عملیات محلی و تصویربرداری

```text
erDiagram
LOCAL_PATIENTS ||--o{ LOCAL_ENCOUNTERS : attends
LOCAL_ENCOUNTERS ||--o{ ORDERS : contains
ORDERS ||--o{ ORDER_PROCEDURES : includes
ORDERS ||--o{ WORKLIST_ITEMS : schedules
ORDERS ||--o| IMAGING_STUDIES : produces
IMAGING_STUDIES ||--o{ DICOM_SERIES : contains
DICOM_SERIES ||--o{ DICOM_INSTANCES : contains
IMAGING_STUDIES ||--o{ REPORTS : interpreted
REPORTS ||--o{ REPORT_VERSIONS : versions
ORDERS ||--o{ LOCAL_AUDIT_EVENTS : audited
IMAGING_STUDIES ||--o{ LOCAL_AUDIT_EVENTS : audited
```

### ۴-۳. قواعد ارتباط Cloud و Edge در مدل داده

Cloud booking_id به‌عنوان مرجع رزرو شبکه‌ای به Edge ارسال می‌شود؛ Edge برای پذیرش، encounter_id و order_id محلی می‌سازد.
ارتباط سفارش و مطالعه از طریق accession_number و StudyInstanceUID نگهداری می‌شود؛ هر دو باید در محدوده مورد انتظار یکتا باشند.
Cloud فقط داده حداقلی لازم برای رزرو و وضعیت کلی را دریافت می‌کند؛ متن گزارش و تصاویر فقط در صورت مجوز و نیاز مشخص مبادله می‌شوند.
برای هر رویداد، event_id جهانی، source_site_id، schema_version، occurred_at و correlation_id الزامی است.

## ۵. استانداردها و قراردادهای API

تمام APIهای پلتفرم باید نسخه‌گذاری‌شده، مستند و دارای قرارداد OpenAPI باشند. مسیر پایه پیشنهادی /api/v1 است. پاسخ‌ها باید ساختار یکنواخت داشته باشند و خطاها از الگوی Problem Details یا قرارداد معادل پیروی کنند.

### ۵-۱. قرارداد عمومی

```text
Request headers:
```
Authorization: Bearer <access-token>
X-Correlation-ID: <uuid>
Idempotency-Key: <unique-key>      # برای عملیات ایجاد/رزرو
X-Client-Version: <semver>
Success:
{
"data": { },
"meta": {
"correlationId": "uuid",
"apiVersion": "v1"
}
}
Error:
{
"type": "https://api.example/errors/capacity-conflict",
"title": "Capacity conflict",
"status": 409,
"code": "CAPACITY_CONFLICT",
"detail": "Selected slot is no longer available",
"correlationId": "uuid"
}

### ۵-۲. APIهای هویت و سازمان


| Method / Path | کارکرد | مجوز پیشنهادی |
| --- | --- | --- |
| GET /api/v1/me | اطلاعات هویت و scopeهای جاری | Authenticated |
| GET /api/v1/tenants | فهرست سازمان‌های مجاز | tenant.read |
| GET /api/v1/sites | فهرست مراکز مجاز | site.read |
| POST /api/v1/sites | ایجاد مرکز | site.create |
| PATCH /api/v1/sites/{siteId} | اصلاح تنظیمات مرکز | site.update |
| GET /api/v1/sites/{siteId}/members | اعضای مرکز | membership.read |
| POST /api/v1/sites/{siteId}/members | افزودن عضو | membership.manage |


### ۵-۳. APIهای کاتالوگ، دستگاه و ظرفیت


| Method / Path | کارکرد | نکته |
| --- | --- | --- |
| GET /api/v1/services | فهرست خدمات | فیلتر modality و location |
| GET /api/v1/sites/{siteId}/services | خدمات فعال مرکز | site scope |
| GET /api/v1/sites/{siteId}/modalities | دستگاه‌های مرکز | عدم افشای اطلاعات حساس شبکه |
| POST /api/v1/sites/{siteId}/modalities | ثبت دستگاه | اعتبارسنجی AE Title و تنظیمات |
| GET /api/v1/availability | جست‌وجوی ظرفیت شبکه | فیلتر خدمت، بازه زمانی و مرکز |
| POST /api/v1/sites/{siteId}/capacity-rules | تعریف قواعد ظرفیت | site manager |
| POST /api/v1/capacity-slots/{id}/block | مسدودسازی ظرفیت | ثبت دلیل و Audit |


### ۵-۴. APIهای نوبت‌دهی


| Method / Path | کارکرد | پاسخ/قاعده |
| --- | --- | --- |
| POST /api/v1/bookings/holds | رزرو موقت ظرفیت | hold_id و expires_at |
| POST /api/v1/bookings | تأیید نوبت | 201؛ Idempotency-Key الزامی |
| GET /api/v1/bookings/{id} | جزئیات نوبت | فقط مالک/مرکز مجاز |
| POST /api/v1/bookings/{id}/cancel | لغو نوبت | ثبت علت و actor |
| POST /api/v1/bookings/{id}/reschedule | تغییر زمان | عملیات اتمیک hold+confirm |
| GET /api/v1/patients/{ref}/bookings | سوابق نوبت مجاز | حداقل‌سازی داده بیمار |


### ۵-۵. APIهای Edge و همگام‌سازی


| Method / Path | کارکرد | کنترل |
| --- | --- | --- |
| POST /api/v1/edge/enroll | ثبت اولیه Edge | کد ثبت یک‌بارمصرف و تأیید ادمین |
| POST /api/v1/edge/heartbeat | اعلام سلامت Edge | mTLS، timestamp و replay protection |
| GET /api/v1/edge/config | دریافت تنظیمات مجاز | امضای نسخه پیکربندی |
| POST /api/v1/edge/sync/batches | ارسال batch رویدادها | event_id یکتا، checksum و schema_version |
| GET /api/v1/edge/sync/pull | دریافت تغییرات مجاز Cloud | cursor و ترتیب رویداد |
| POST /api/v1/edge/sync/ack | تأیید دریافت/پردازش | batch_id و نتیجه هر رویداد |
| POST /api/v1/edge/commands/{id}/ack | تأیید فرمان Cloud | فقط فرمان‌های allowlist شده |


### ۵-۶. APIهای RIS، گزارش و مطالعه


| Method / Path | کارکرد | قاعده |
| --- | --- | --- |
| POST /api/v1/encounters | ثبت پذیرش محلی/مرکزی | site scope |
| POST /api/v1/orders | ثبت سفارش تصویربرداری | اعتبارسنجی خدمت و ارجاع |
| GET /api/v1/worklist | صف کار | فیلتر مرکز، modality و زمان |
| POST /api/v1/studies/link | اتصال Study UID به سفارش | اعتبارسنجی UID و accession |
| GET /api/v1/studies/{id} | فراداده مطالعه | مجوز بالینی |
| POST /api/v1/reports | ایجاد پیش‌نویس گزارش | نسخه‌بندی |
| POST /api/v1/reports/{id}/review | ارسال برای بازبینی | workflow transition |
| POST /api/v1/reports/{id}/sign | امضای گزارش | MFA/reauth و مجوز radiologist |
| GET /api/v1/reports/{id} | دریافت گزارش | مجوز و ثبت Audit |


### ۵-۷. DICOMweb و FHIR

برای تصاویر، DICOMweb شامل QIDO-RS برای جست‌وجو، WADO-RS برای بازیابی و STOW-RS برای ذخیره‌سازی است. پیاده‌سازی باید با نسخه جاری استاندارد DICOM و قابلیت‌های واقعی PACS انتخاب‌شده تطبیق داده شود. دسترسی به DICOMweb باید پشت لایه احراز هویت، مجوزدهی و Audit قرار گیرد؛ استاندارد DICOMweb به‌تنهایی سیاست امنیتی سامانه را تعیین نمی‌کند.
QIDO-RS: جست‌وجوی Study/Series/Instance با محدودسازی site و مجوز کاربر.
WADO-RS: بازیابی metadata، instance، frame و rendered representation طبق نیاز Viewer.
STOW-RS: دریافت instanceها با کنترل checksum، وضعیت ذخیره‌سازی و ثبت خطا.
HL7 FHIR: نگاشت منابع Patient، Practitioner، Organization، Location، ServiceRequest، Appointment، ImagingStudy، DiagnosticReport و AuditEvent بر اساس Implementation Guide توافق‌شده.
نسخه FHIR (R4/R5) در قرارداد هر یکپارچه‌سازی صریحاً تثبیت شود؛ نسخه‌ها بدون توافق تغییر نکنند.
منابع استاندارد: DICOM PS3.18 و HL7 FHIR. ارجاع‌ها در بخش منابع آمده‌اند.

## ۶. گردش کار تفصیلی ماژول‌ها


### ۶-۱. مدیریت سازمان و مراکز

```text
گردش کار: ایجاد Tenant → ثبت Site → تعریف منطقه زمانی و مشخصات → ثبت خدمات و مودالیتی‌ها → ایجاد Edge Node → تخصیص مدیر مرکز → فعال‌سازی مرکز.
```
قواعد: site_id در همه درخواست‌های مرکز بررسی شود؛ غیرفعال‌سازی مرکز نباید تاریخچه بالینی یا Audit را حذف کند.

### ۶-۲. مدیریت هویت و دسترسی

```text
گردش کار: ورود از Identity Provider → صدور توکن کوتاه‌عمر → تعیین tenant/site scope → ارزیابی permission → اجرای درخواست → ثبت Audit.
```
نقش‌ها: NetworkAdmin، TenantAdmin، SiteAdmin، Scheduler، Receptionist، Technologist، Radiologist، Referrer، Auditor و Support محدود.

### ۶-۳. نوبت‌دهی شبکه‌ای

```text
گردش کار: جست‌وجوی خدمت/مرکز → دریافت availability → ایجاد hold → تأیید بیمار/اطلاعات لازم → تأیید نهایی → ارسال booking event به Edge → تأیید دریافت Edge.
```
در صورت عدم پاسخ Edge، رزرو مرکزی در وضعیت CONFIRMED_PENDING_SITE_ACK قرار گیرد؛ سیاست timeout و تماس عملیاتی تعریف شود.

### ۶-۴. پذیرش و RIS

```text
گردش کار: دریافت رزرو یا مراجعه walk-in → تطبیق هویت → ثبت encounter → کنترل مدارک/آمادگی → ایجاد ServiceRequest/Order → تولید accession number → صف کار.
```
پذیرش محلی باید در قطعی Cloud فعال باشد؛ رزروهای محلی با برچسب OFFLINE_ORIGIN مشخص شوند.

### ۶-۵. مدیریت Worklist و دستگاه

```text
گردش کار: تبدیل Order به Worklist Item → اعتبارسنجی modality و اطلاعات بیمار → انتشار MWL → انتخاب سفارش در دستگاه → اجرای مطالعه → دریافت MPPS در صورت پشتیبانی.
```
DICOM MWL و MPPS در سطح سازگاری دستگاه‌ها بررسی شود؛ برای تجهیزات فاقد پشتیبانی، روش جایگزین کنترل‌شده تعریف شود.

### ۶-۶. PACS و آرشیو

```text
گردش کار: دریافت DICOM → اعتبارسنجی header و UID → ثبت metadata → ذخیره امن فایل → checksum → تأیید ذخیره → اتصال Study به Order → پایش replication/backup.
```
UID تکراری یا ناسازگار باید به صف خطا برود؛ پاک‌سازی فایل نباید بدون بررسی ارجاعات و سیاست نگهداری انجام شود.

### ۶-۷. Viewer

```text
گردش کار: احراز هویت → درخواست دسترسی مطالعه → ارزیابی site/patient context → تولید مجوز کوتاه‌مدت → QIDO/WADO → ثبت رخداد مشاهده.
```
URL مستقیم یا شناسه مطالعه به‌تنهایی مجوز محسوب نمی‌شود؛ توکن تصویر نباید در URL عمومی یا لاگ درج شود.

### ۶-۸. گزارش‌نویسی

```text
گردش کار: انتخاب مطالعه → ایجاد draft → ذخیره نسخه → ارسال به بازبینی → اصلاح → امضای رادیولوژیست مجاز → انتشار → تحویل نتیجه.
```
پس از امضا، نسخه نهایی immutable باشد؛ اصلاح بعدی با addendum یا نسخه اصلاحی و ارجاع به نسخه قبلی انجام شود.

### ۶-۹. اعلان‌ها

```text
گردش کار: ایجاد رویداد business → قرارگیری در Notification Queue → انتخاب کانال مجاز → ارسال → دریافت وضعیت → retry محدود → ثبت نتیجه.
```
محتوای پیامک/ایمیل نباید اطلاعات بالینی حساس بیش از حد لازم داشته باشد.

### ۶-۱۰. مدیریت و پایش Edge

```text
گردش کار: ثبت Agent → heartbeat → جمع‌آوری سلامت سرویس/دیسک/صف → هشدار → دریافت پیکربندی امضاشده → گزارش نسخه → به‌روزرسانی کنترل‌شده.
```
فرمان‌های Cloud محدود به allowlist؛ دسترسی shell عمومی از Cloud به Edge ممنوع باشد.

### ۶-۱۱. MAIC و پژوهش

```text
گردش کار: ثبت هدف پژوهش → بررسی مجوز و مبنای استفاده → انتخاب داده حداقلی → de-identification → کنترل کیفیت → ثبت dataset manifest → اجرای تحلیل مجاز → ثبت lineage.
```
داده قابل شناسایی فقط با مجوز معتبر و کنترل جداگانه؛ خروجی پژوهشی نیز باید از نظر احتمال بازشناسایی بررسی شود.

### ۶-۱۲. گزارش مدیریتی

```text
گردش کار: تجمیع رویدادهای مجاز → حذف/کاهش شناسه‌های شخصی → محاسبه شاخص‌ها → نمایش بر اساس نقش و محدوده سازمانی.
```
داشبورد مدیریتی نباید به مسیر دور زدن دسترسی پرونده بالینی تبدیل شود.

## ۷. مشخصات ارتباط Edge با Cloud


### ۷-۱. اصول ارتباط

ارتباط پیش‌فرض از Edge به Cloud و روی TLS برقرار شود؛ هیچ پورت مدیریتی عمومی به LAN مرکز باز نشود.
برای احراز هویت Edge از گواهی اختصاصی هر node و ترجیحاً mTLS استفاده شود.
هر Edge دارای edge_id، site_id، certificate serial، software version و آخرین heartbeat باشد.
تبادل داده با REST/JSON برای فرمان و فراداده و صف رویداد پایدار برای همگام‌سازی انجام شود.
برای فایل‌های حجیم، انتقال resumable و کنترل checksum استفاده شود؛ انتقال تصاویر باید بر اساس سیاست محل نگهداری و مجوز باشد.

### ۷-۲. قالب رویداد همگام‌سازی

{
"eventId": "uuid",
"eventType": "Order.StatusChanged",
"schemaVersion": 1,
"source": {
"edgeId": "edge-uuid",
"siteId": "site-uuid"
},
"aggregate": {
"type": "Order",
"id": "local-order-uuid",
"version": 12
},
"occurredAt": "2026-12-06T06:30:00Z",
"correlationId": "uuid",
"payload": {
"cloudBookingId": "uuid",
"status": "IN_PROGRESS"
}
}

### ۷-۳. تضمین‌های همگام‌سازی


| موضوع | الزام طراحی |
| --- | --- |
| تحویل پیام | At-least-once؛ پردازش idempotent با eventId |
| ترتیب | ترتیب در محدوده aggregate با aggregate_version |
| تکرار | جدول Inbox و unique constraint برای eventId |
| ارسال | Transactional Outbox در تراکنش تغییر داده |
| Retry | Exponential backoff با سقف و jitter |
| خطای دائمی | Dead-letter queue و ابزار بازپخش کنترل‌شده |
| تعارض | قواعد مالکیت داده و نسخه؛ نه last-write-wins عمومی |
| امنیت | mTLS، امضای پیکربندی/فرمان، محدودیت scope |
| قابلیت ردیابی | correlation_id، batch_id، event_id و audit |
| زمان | UTC، همگام‌سازی ساعت سیستم و کنترل clock drift |


### ۷-۴. سیاست مالکیت داده و تعارض

رزرو شبکه‌ای: Cloud مالک وضعیت رزرو است؛ Edge وضعیت دریافت و پذیرش محلی را گزارش می‌کند.
Encounter، Order، Worklist و Report: Edge/مرکز مالک رکورد عملیاتی است؛ Cloud فقط نسخه خلاصه مجاز را نگهداری می‌کند.
فراداده DICOM و فایل تصویر: PACS محلی مرجع است؛ Cloud فقط شاخص/ارجاع مجاز را نگه می‌دارد.
تنظیمات سازمانی و سیاست دسترسی: Cloud مالک است؛ Edge فقط نسخه امضاشده و cache محدود دارد.
اگر دو تغییر ناسازگار رخ دهد، رکورد به CONFLICT_REVIEW می‌رود و توسط نقش مجاز حل می‌شود؛ overwrite خودکار ممنوع است.

### ۷-۵. حالت آفلاین و بازیابی

در قطع Cloud، Edge باید پذیرش، اجرای سفارش‌های موجود، دریافت DICOM و ثبت وضعیت محلی را ادامه دهد. قابلیت رزرو کاملاً جدید شبکه‌ای به Cloud وابسته است؛ مرکز می‌تواند طبق سهمیه آفلاین از پیش تعریف‌شده رزرو محلی ثبت کند. پس از اتصال مجدد، Edge ابتدا heartbeat و وضعیت نسخه را ارسال می‌کند، سپس رویدادهای Outbox را به ترتیب منطقی می‌فرستد و در پایان cursor همگام‌سازی را به‌روزرسانی می‌کند.
هدف بازیابی پیشنهادی برای عملیات محلی: بدون توقف در قطعی Cloud؛ وابسته به سلامت برق، LAN و سرور محلی.
RPO/RTO نهایی باید با مالک کسب‌وکار و مسئول زیرساخت تصویب شود؛ مقدار قطعی بدون شناخت ظرفیت و زیرساخت تعیین نشود.
Backup دیتابیس و PACS جداگانه، رمزگذاری‌شده و دارای آزمون بازیابی دوره‌ای باشد.
بازیابی Cloud نباید موجب ارسال دوباره رزرو یا سفارش شود؛ Inbox/Outbox و کلیدهای idempotency حفظ شوند.

## ۸. مدل امنیت و حریم خصوصی


### ۸-۱. مدل هویت و دسترسی

OIDC برای ورود کاربران و OAuth 2.0 برای مجوز دسترسی API؛ Authorization Code + PKCE برای کلاینت‌های عمومی.
توکن دسترسی کوتاه‌عمر؛ refresh token rotation و ابطال نشست در صورت ریسک.
RBAC برای نقش پایه و ABAC برای محدودیت‌های site، tenant، نوع داده، رابطه درمانی و هدف دسترسی.
حداقل دسترسی (Least Privilege)، تفکیک وظایف و بازبینی دوره‌ای نقش‌ها.
برای امضای گزارش، تغییر مجوز حساس و عملیات مدیریتی، احراز مجدد/MFA بر اساس ریسک.

### ۸-۲. ماتریس نقش نمونه


| نقش | دامنه مجاز نمونه | محدودیت |
| --- | --- | --- |
| NetworkAdmin | مدیریت فنی شبکه و تنظیمات | دسترسی بالینی پیش‌فرض ندارد |
| TenantAdmin | مدیریت مراکز و اعضای سازمان | فقط tenant خود |
| SiteAdmin | تنظیمات مرکز، دستگاه و کاربران | فقط site خود |
| Scheduler | مشاهده ظرفیت و مدیریت رزرو | بدون دسترسی به تصاویر/گزارش |
| Receptionist | پذیرش و اطلاعات لازم بیمار | بدون امضای گزارش |
| Technologist | Worklist و وضعیت تصویربرداری | دسترسی بر اساس وظیفه و مرکز |
| Radiologist | مشاهده مطالعه و گزارش‌نویسی | فقط مطالعات مجاز |
| Referrer | مشاهده نتایج ارجاع‌شده | فقط رابطه ارجاعی مجاز |
| Auditor | مشاهده رویدادهای ممیزی | بدون تغییر داده عملیاتی |
| Support | عیب‌یابی فنی محدود | دسترسی موقت، ثبت‌شده و تأییدشده |


### ۸-۳. حفاظت داده

TLS 1.2+ (ترجیحاً TLS 1.3) در انتقال؛ رمزگذاری دیسک/پشتیبان و مدیریت کلید در حالت سکون.
کلیدها و secretها در Secret Manager؛ عدم قراردادن کلید در repository، image یا فایل پیکربندی عمومی.
تفکیک داده هویتی، بالینی، عملیاتی و پژوهشی؛ ماسک‌سازی داده در محیط توسعه و تست.
کنترل دسترسی ردیفی یا فیلتر اجباری site_id در لایه repository/service؛ آزمون منفی برای جلوگیری از cross-site access.
سیاست retention و حذف/ناشناس‌سازی بر اساس قوانین حوزه قضایی و قرارداد مرکز.
ثبت دسترسی به مطالعه، دانلود تصویر، مشاهده گزارش، چاپ، خروجی گرفتن و تغییر مجوز.

### ۸-۴. Audit و پاسخ‌گویی

Audit append-only یا با کنترل دستکاری؛ تغییر/حذف رویداد فقط با رویه مدیریتی قابل ممیزی.
ثبت actor، actor_type، site_id، patient/study reference در قالب محافظت‌شده، action، resource، timestamp، source IP/agent و correlation_id.
عدم ثبت محتوای کامل تصویر، توکن، رمز عبور یا داده حساس در logهای عمومی.
هشدار برای ورود غیرعادی، دسترسی حجیم، جست‌وجوی گسترده، دانلود پرتعداد و تغییر نقش.
رویه Incident Response شامل تشخیص، مهار، حفظ شواهد، ارزیابی اثر، اطلاع‌رسانی قانونی و اصلاح.

### ۸-۵. کنترل‌های امنیتی توسعه

تهدیدمدل‌سازی برای ورود، رزرو، Viewer، Edge enrollment، sync و دسترسی پژوهشی.
اعتبارسنجی ورودی، query parameter، فایل DICOM و metadata؛ محدودیت حجم/نرخ و اسکن فایل در صورت نیاز.
محافظت در برابر SQLi، XSS، CSRF، SSRF، IDOR/BOLA، replay، brute force و privilege escalation.
محدودسازی CORS، CSP، HSTS، secure cookie، rate limiting و مدیریت خطا بدون افشای جزئیات.
Dependency scanning، SAST، DAST، SBOM، امضای artifact و کنترل زنجیره تأمین.
تست مجوزدهی بین مراکز و tenantها در هر release.

## ۹. الزامات غیرعملکردی


| حوزه | الزام پیشنهادی/قابل تصویب |
| --- | --- |
| دسترس‌پذیری | تعریف SLA جدا برای Cloud، Edge و PACS؛ عملیات محلی نباید به Cloud وابسته باشد. |
| کارایی API | هدف اولیه p95 برای APIهای عادی کمتر از 500ms در شرایط بار توافق‌شده؛ جست‌وجوی تصاویر جداگانه سنجیده شود. |
| مقیاس‌پذیری | افزایش افقی API/Worker؛ جداسازی بار DICOM و گزارش‌گیری از API تراکنشی. |
| پایداری | Timeout، retry محدود، circuit breaker و queue برای وابستگی بیرونی. |
| قابلیت نگهداری | ماژول‌های مستقل، migration نسخه‌دار، OpenAPI، ADR و تست خودکار. |
| قابلیت مشاهده | Metrics، structured logs، tracing و health checks بدون PHI. |
| بومی‌سازی | پشتیبانی فارسی/RTL و منطقه زمانی هر مرکز؛ ذخیره زمان UTC. |
| پشتیبان‌گیری | نسخه‌برداری رمزگذاری‌شده، خارج از سرور اصلی و آزمون restore. |
| سازگاری | ماتریس سازگاری PACS، Viewer، modality، DICOM conformance و FHIR profiles. |

مقادیر SLA، RPO، RTO و ظرفیت هم‌زمان باید در مرحله ظرفیت‌سنجی و با آزمون بار واقعی نهایی شوند؛ اعداد فوق هدف اولیه طراحی‌اند و تضمین عملکرد نیستند.

## ۱۰. محیط‌ها، استقرار و عملیات


| محیط | کاربرد | قاعده |
| --- | --- | --- |
| DEV | توسعه روزانه | داده ساختگی؛ secret جدا |
| TEST/QA | تست یکپارچه و پذیرش | داده مصنوعی/ناشناس‌سازی‌شده |
| STAGING | تمرین انتشار و مهاجرت | پیکربندی نزدیک Production |
| PRODUCTION CLOUD | سرویس مرکزی | HA، monitoring، backup، secrets |
| PRODUCTION EDGE | هر مرکز | نسخه امضاشده، backup محلی، rollback |


### ۱۰-۱. الگوی انتشار

Build یک‌بار و انتشار artifact نسخه‌دار و امضاشده.
Migration دیتابیس با مرحله‌بندی expand/contract؛ حذف ستون قبل از اطمینان از عدم استفاده ممنوع.
به‌روزرسانی Edge به‌صورت canary یا گروه‌بندی مراکز و امکان rollback.
پیکربندی محیطی از secretها جدا؛ تغییر پیکربندی مهم دارای نسخه و امضا.
قبل از انتشار: تست واحد، یکپارچه، قرارداد API، امنیت، DICOM interoperability و بازیابی.

### ۱۰-۲. مشاهده‌پذیری

Metrics: API latency، error rate، queue depth، sync lag، Edge heartbeat، disk capacity، PACS ingest rate و failed DICOM objects.
Logs: JSON ساختاریافته با correlation_id و بدون PHI غیرضروری.
Tracing: ردیابی درخواست از Cloud API تا رویداد Edge با trace context.
Alerting: آستانه‌های قابل تنظیم برای توقف sync، پرشدن دیسک، خرابی PACS، انقضای گواهی و خطای backup.

## ۱۱. راهبرد آزمون و معیار پذیرش


| نوع آزمون | سناریوهای الزامی |
| --- | --- |
| Unit | قواعد ظرفیت، state transition، RBAC/ABAC، mapping و validation |
| Integration | Cloud API + PostgreSQL، Edge + Local DB، Outbox/Inbox، Notification |
| Contract | سازگاری OpenAPI، schema_version رویدادها و FHIR profiles |
| DICOM | QIDO/WADO/STOW، UID، transfer syntax، MWL/MPPS و Viewer |
| Security | BOLA/IDOR، cross-site access، token replay، mTLS، rate limit، audit |
| Resilience | قطع Cloud، قطع LAN، restart Edge، duplicate event، delayed event، disk full |
| Performance | بار هم‌زمان رزرو، جست‌وجوی availability، ورود DICOM و بازیابی مطالعه |
| Recovery | بازیابی DB، PACS metadata و فایل‌ها؛ تطبیق checksum و ارجاعات |
| UAT | پذیرش، تکنولوژیست، رادیولوژیست، مدیر مرکز و مدیر شبکه |


### ۱۱-۱. معیارهای پذیرش کلیدی

رزرو هم‌زمان بیش از ظرفیت تعریف‌شده ممکن نباشد.
درخواست تکراری با Idempotency-Key رزرو مضاعف نسازد.
کاربر یک مرکز نتواند داده مرکز دیگر را از API، Viewer یا export دریافت کند.
قطع ارتباط Cloud مانع عملیات محلی تعریف‌شده نشود.
پس از اتصال مجدد، رویدادها بدون گم‌شدن و بدون اعمال دوباره اثر تجاری همگام شوند.
گزارش امضاشده بدون ایجاد نسخه اصلاحی قابل بازنویسی نباشد.
هر دسترسی به مطالعه و گزارش حساس در Audit قابل ردیابی باشد.
بازیابی نسخه پشتیبان در محیط جداگانه با نتیجه قابل اثبات انجام شود.

## ۱۲. نقشه راه پیاده‌سازی


| فاز | خروجی | وابستگی/دروازه خروج |
| --- | --- | --- |
| ۰. تحلیل و تثبیت | Glossary، نیازمندی‌ها، ADR، threat model، DICOM conformance target | تأیید مالک محصول و نماینده مرکز |
| ۱. هسته سازمانی | Tenant/Site، Identity، RBAC/ABAC، Audit، کاتالوگ | تست جداسازی tenant/site |
| ۲. نوبت‌دهی | Availability، capacity، hold، confirm، cancel، reschedule | تست concurrency و idempotency |
| ۳. Edge Foundation | Enrollment، mTLS، heartbeat، config، Outbox/Inbox | تست قطعی/اتصال مجدد |
| ۴. RIS و پذیرش | Patient reference، Encounter، Order، Worklist | UAT پذیرش و تکنولوژیست |
| ۵. PACS و Viewer | DICOM gateway، QIDO/WADO/STOW، Viewer integration | DICOM interoperability test |
| ۶. گزارش‌نویسی | Draft، review، sign، addendum، delivery | UAT رادیولوژیست و Audit |
| ۷. عملیات و تحلیل | Monitoring، dashboards، backup/restore، notifications | آزمون بازیابی و عملیات |
| ۸. MAIC | Approval workflow، de-identification، dataset lineage | ارزیابی حریم خصوصی و مجوز پژوهش |


### ۱۲-۱. اولویت توسعه

پیشنهاد اجرایی: ابتدا مدل داده و قراردادهای API تثبیت شوند؛ سپس Tenant/Site، Identity، Audit و Capacity پیاده‌سازی شوند. اتصال PACS و Viewer قبل از تثبیت شناسه‌های بیمار/سفارش/مطالعه و مجوز دسترسی، ریسک دوباره‌کاری ایجاد می‌کند.

## ۱۳. تصمیم‌های معماری (ADR) و موارد نیازمند تصویب


| شناسه | تصمیم/موضوع | وضعیت |
| --- | --- | --- |
| ADR-001 | مدل Hybrid Cloud + Local Edge | مبنای تثبیت‌شده |
| ADR-002 | نوبت‌دهی شبکه‌ای مرکزی و پذیرش مستقل مرکز | مبنای تثبیت‌شده |
| ADR-003 | نگهداری تصاویر در PACS محلی | مبنای تثبیت‌شده |
| ADR-004 | Modular Monolith در شروع؛ امکان استخراج سرویس‌ها | پیشنهاد فنی |
| ADR-005 | PostgreSQL برای داده تراکنشی | پیشنهاد فنی |
| ADR-006 | DICOMweb برای دسترسی وب به تصاویر | پیشنهاد فنی؛ نیازمند تطبیق PACS |
| ADR-007 | OIDC/OAuth2 و mTLS برای Edge | پیشنهاد امنیتی |
| ADR-008 | FHIR version و Implementation Guide | نیازمند تصویب یکپارچه‌سازی |
| ADR-009 | RPO/RTO، SLA و retention | نیازمند تصویب کسب‌وکار/حقوقی |
| ADR-010 | سیاست داده MAIC و سطح de-identification | نیازمند تصویب حریم خصوصی/پژوهش |


### ۱۳-۱. مواردی که پیش از Production باید نهایی شوند

کشور/حوزه قضایی محل استقرار و الزامات نگهداری و پردازش داده سلامت.
نسخه FHIR و پروفایل‌های تبادل مورد توافق با HIS/بیمه/سامانه‌های بیرونی.
فهرست دستگاه‌ها و PACSهای واقعی و DICOM Conformance Statement آن‌ها.
سیاست هویت بیمار، MPI، duplicate patient و merge/unmerge.
سیاست رضایت، دسترسی بیمار، اشتراک با پزشک ارجاع‌دهنده و دسترسی اضطراری (break-glass).
تعرفه، پرداخت، بیمه و سیاست no-show/cancellation.
ظرفیت مراکز، حجم تصاویر، مدت نگهداری، سرعت لینک و اندازه backup.
مسئولیت امضای گزارش، امضای الکترونیکی و اعتبار قانونی گزارش.

## ۱۴. واژه‌نامه


| اصطلاح | تعریف |
| --- | --- |
| Tenant | سازمان/مجموعه مالک یک یا چند مرکز |
| Site | مرکز تصویربرداری عضو شبکه |
| Edge | گره نرم‌افزاری و زیرساخت محلی مرکز |
| PACS | سامانه آرشیو و ارتباط تصاویر پزشکی |
| RIS | سامانه اطلاعات رادیولوژی و گردش کار |
| DICOM | استاندارد تبادل و ذخیره اطلاعات تصویربرداری پزشکی |
| DICOMweb | سرویس‌های وب DICOM شامل QIDO-RS، WADO-RS و STOW-RS |
| MWL | Modality Worklist؛ فهرست سفارش‌های قابل دریافت توسط دستگاه |
| MPPS | Modality Performed Procedure Step؛ وضعیت اجرای اقدام |
| Accession Number | شناسه سفارش/درخواست تصویربرداری در گردش کار |
| StudyInstanceUID | شناسه یکتای Study در DICOM |
| Outbox/Inbox | الگوی ثبت پایدار رویداد خروجی و جلوگیری از پردازش تکراری ورودی |
| mTLS | TLS دوطرفه با احراز هویت گواهی کلاینت و سرور |
| ABAC | کنترل دسترسی مبتنی بر ویژگی‌های کاربر، منبع و زمینه |
| MAIC | مرکز نوآوری هوش مصنوعی پزشکی |


## ۱۵. منابع استاندارد و مراجع فنی

DICOM PS3.18 — Web Services (نسخه جاری)
https://dicom.nema.org/Medical/dicom/current/output/html/part18.html
تعریف سرویس‌های DICOMweb؛ QIDO-RS، WADO-RS و STOW-RS.
HL7 FHIR Specification
https://www.hl7.org/fhir/
استاندارد تبادل داده سلامت؛ انتخاب نسخه و پروفایل باید در پروژه تثبیت شود.
IETF RFC 9700 — OAuth 2.0 Security Best Current Practice
https://www.rfc-editor.org/rfc/rfc9700.html
توصیه‌های امنیتی به‌روز OAuth 2.0، احراز هویت کلاینت و کاهش خطر سرقت/بازپخش توکن.
OWASP Application Security Verification Standard 5.0
https://asvs.owasp.org/
چارچوب کنترل‌های امنیتی برای طراحی، توسعه و آزمون برنامه‌های وب.

## ۱۶. جمع‌بندی و مرجعیت سند

این سند مبنای فنی پیشنهادی برای آغاز توسعه Rayan Imaging است. تیم توسعه باید نیازمندی‌ها را به User Story، قرارداد OpenAPI، migration دیتابیس، تست پذیرش و ADR قابل ردیابی تبدیل کند. هر تغییری که بر مرز Cloud/Edge، مالکیت داده، امنیت، شناسه‌های بالینی یا قرارداد همگام‌سازی اثر می‌گذارد باید پیش از پیاده‌سازی در نسخه جدید سند ثبت و تصویب شود.
توجه: این سند جایگزین ارزیابی تخصصی امنیت، حریم خصوصی، ایمنی بالینی، الزامات قانونی یا تأییدیه‌های لازم برای استفاده واقعی در محیط درمانی نیست. پیش از بهره‌برداری باید آزمون‌های فنی، عملیاتی و بالینی متناسب با محل استقرار انجام شوند.

---
*پایان سند — Rayan Imaging Technical Architecture v1.1*