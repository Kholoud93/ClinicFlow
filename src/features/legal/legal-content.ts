// Draft legal texts for Eyadix. Have a lawyer review them (Egypt's Personal
// Data Protection Law No. 151 of 2020) before relying on them with paying
// clinics. Update LEGAL_UPDATED whenever the wording changes.

export const LEGAL_CONTACT_EMAIL = 'support@eyadix.app'
export const LEGAL_UPDATED = '2026-12-03'

export type LegalSection = { heading: string; paragraphs: string[] }
export type LegalDocument = { title: string; intro: string; sections: LegalSection[] }
export type LegalKind = 'privacy' | 'terms'

const en: Record<LegalKind, LegalDocument> = {
  privacy: {
    title: 'Privacy policy',
    intro:
      'Eyadix is software that clinics use to run appointments, patient files and billing. This policy explains what data the service holds, why, and how it is protected.',
    sections: [
      {
        heading: 'Who is responsible for your data',
        paragraphs: [
          'Each clinic decides what information it records about its patients and is responsible for it. Eyadix stores and processes that information on the clinic’s behalf and only to provide the service.',
          'If you are a patient, contact your clinic first about your records. You can also write to us and we will pass your request to the clinic.',
        ],
      },
      {
        heading: 'What we hold',
        paragraphs: [
          'Clinic staff accounts: name, email, phone number and role.',
          'Patients: the details the clinic enters, such as name, phone, date of birth, appointments, invoices and payments, and clinical notes, prescriptions and questionnaire answers where the clinic uses them.',
          'Online booking: the name, phone and email a patient enters when booking a visit.',
          'Technical data: a log of important actions in the clinic account, kept for security.',
        ],
      },
      {
        heading: 'How we use it',
        paragraphs: [
          'Only to run the service for the clinic: showing records to authorised staff, sending appointment reminders and password reset emails, and keeping the system secure.',
          'We do not sell data, use it for advertising, or share it with anyone except the providers that host the service.',
        ],
      },
      {
        heading: 'Where it is stored',
        paragraphs: [
          'The service runs on Render and MongoDB Atlas servers in Frankfurt, Germany, and the website is served through Cloudflare. Data is encrypted in transit (HTTPS) and at rest.',
        ],
      },
      {
        heading: 'Who can see it',
        paragraphs: [
          'Inside a clinic, each staff member sees only what their role allows. For example, clinical notes are limited to practitioners and clinic managers, and revenue figures to owners, admins and accountants.',
          'Clinics cannot see each other’s data. Eyadix staff access clinic data only when needed to fix a problem the clinic reports.',
        ],
      },
      {
        heading: 'How long we keep it',
        paragraphs: [
          'Data is kept while the clinic’s subscription is active. When a clinic leaves, it can ask for an export, and the data is deleted afterwards, except what the law requires us to keep.',
        ],
      },
      {
        heading: 'Your rights',
        paragraphs: [
          'You can ask to see, correct or delete your personal data, or object to how it is used, as provided by Egypt’s Personal Data Protection Law No. 151 of 2020.',
        ],
      },
    ],
  },
  terms: {
    title: 'Terms of use',
    intro: 'These terms apply to clinics and staff who use Eyadix, and to patients who book through it.',
    sections: [
      {
        heading: 'The service',
        paragraphs: [
          'Eyadix provides online software to manage appointments, patients, clinical records and billing. It is a tool for the clinic; it does not give medical advice, and medical decisions remain with the clinic’s practitioners.',
        ],
      },
      {
        heading: 'Accounts',
        paragraphs: [
          'Keep your password private and change the temporary one you receive. The clinic owner is responsible for who they give access to and for removing staff who leave.',
        ],
      },
      {
        heading: 'The clinic’s responsibilities',
        paragraphs: [
          'The clinic is responsible for the accuracy of what it records and for having patients’ consent where the law requires it.',
          'The service must not be used for anything unlawful or to access another clinic’s data.',
        ],
      },
      {
        heading: 'Subscription and payment',
        paragraphs: [
          'Clinics subscribe monthly or yearly at the price agreed with Eyadix. A trial period, where offered, is free for the agreed time. If a subscription is not renewed, access may be suspended.',
        ],
      },
      {
        heading: 'Availability and backups',
        paragraphs: [
          'We work to keep the service available and the data backed up, but cannot promise it will never be interrupted. During a trial, clinics should keep their previous records in parallel.',
        ],
      },
      {
        heading: 'Ending the service',
        paragraphs: [
          'A clinic can stop at any time and ask for an export of its data. We may suspend an account that breaks these terms.',
        ],
      },
      {
        heading: 'Changes',
        paragraphs: ['We may update these terms; the date below shows the latest version. Continued use means you accept the update.'],
      },
    ],
  },
}

const ar: Record<LegalKind, LegalDocument> = {
  privacy: {
    title: 'سياسة الخصوصية',
    intro:
      'Eyadix برنامج تستخدمه العيادات لإدارة المواعيد وملفات المرضى والفواتير. توضّح هذه السياسة البيانات التي تحفظها الخدمة، ولماذا، وكيف نحميها.',
    sections: [
      {
        heading: 'من المسؤول عن بياناتك',
        paragraphs: [
          'كل عيادة تقرر ما تسجله من معلومات عن مرضاها، وهي المسؤولة عنها. Eyadix يحفظ هذه المعلومات ويعالجها نيابةً عن العيادة، ولتقديم الخدمة فقط.',
          'إذا كنت مريضًا، تواصل مع عيادتك أولًا بخصوص ملفك. ويمكنك أيضًا مراسلتنا وسننقل طلبك إلى العيادة.',
        ],
      },
      {
        heading: 'البيانات التي نحفظها',
        paragraphs: [
          'حسابات موظفي العيادة: الاسم والبريد الإلكتروني ورقم الهاتف والدور.',
          'المرضى: ما تُدخله العيادة، مثل الاسم والهاتف وتاريخ الميلاد والمواعيد والفواتير والمدفوعات، والملاحظات العلاجية والروشتات وإجابات الاستبيانات إذا كانت العيادة تستخدمها.',
          'الحجز الأونلاين: الاسم والهاتف والبريد الذي يكتبه المريض عند الحجز.',
          'بيانات تقنية: سجل بالإجراءات المهمة في حساب العيادة، للحماية.',
        ],
      },
      {
        heading: 'كيف نستخدمها',
        paragraphs: [
          'لتشغيل الخدمة للعيادة فقط: عرض الملفات للموظفين المصرّح لهم، وإرسال تذكيرات المواعيد ورسائل إعادة تعيين كلمة المرور، والحفاظ على أمان النظام.',
          'لا نبيع البيانات، ولا نستخدمها في الإعلانات، ولا نشاركها مع أحد إلا مزوّدي الاستضافة الذين تعمل عليهم الخدمة.',
        ],
      },
      {
        heading: 'أين تُحفظ',
        paragraphs: [
          'تعمل الخدمة على خوادم Render وMongoDB Atlas في فرانكفورت بألمانيا، ويُقدَّم الموقع عبر Cloudflare. البيانات مشفّرة أثناء النقل (HTTPS) وأثناء التخزين.',
        ],
      },
      {
        heading: 'من يستطيع رؤيتها',
        paragraphs: [
          'داخل العيادة، يرى كل موظف ما يسمح به دوره فقط. مثلًا، الملاحظات العلاجية للأطباء والمعالجين ومديري العيادة فقط، وأرقام الإيرادات للمالك والمدير والمحاسب فقط.',
          'لا تستطيع عيادة رؤية بيانات عيادة أخرى. ولا يطّلع فريق Eyadix على بيانات عيادة إلا عند الحاجة لإصلاح مشكلة أبلغت عنها العيادة.',
        ],
      },
      {
        heading: 'مدة الاحتفاظ',
        paragraphs: [
          'نحتفظ بالبيانات طوال مدة اشتراك العيادة. عند إنهاء الاشتراك، يمكن للعيادة طلب نسخة من بياناتها، ثم تُحذف، باستثناء ما يُلزمنا القانون بالاحتفاظ به.',
        ],
      },
      {
        heading: 'حقوقك',
        paragraphs: [
          'يحق لك طلب الاطلاع على بياناتك الشخصية أو تصحيحها أو حذفها، أو الاعتراض على طريقة استخدامها، وفقًا لقانون حماية البيانات الشخصية المصري رقم 151 لسنة 2020.',
        ],
      },
    ],
  },
  terms: {
    title: 'شروط الاستخدام',
    intro: 'تنطبق هذه الشروط على العيادات والموظفين الذين يستخدمون Eyadix، وعلى المرضى الذين يحجزون من خلاله.',
    sections: [
      {
        heading: 'الخدمة',
        paragraphs: [
          'يقدّم Eyadix برنامجًا أونلاين لإدارة المواعيد والمرضى والملفات العلاجية والفواتير. هو أداة للعيادة، ولا يقدّم استشارات طبية، والقرارات الطبية مسؤولية أطباء العيادة ومعالجيها.',
        ],
      },
      {
        heading: 'الحسابات',
        paragraphs: [
          'حافظ على سرية كلمة المرور، وغيّر كلمة المرور المؤقتة التي تصلك. مالك العيادة مسؤول عمّن يمنحه صلاحية الدخول، وعن إيقاف حسابات الموظفين الذين يتركون العمل.',
        ],
      },
      {
        heading: 'مسؤوليات العيادة',
        paragraphs: [
          'العيادة مسؤولة عن صحة ما تسجله، وعن الحصول على موافقة المرضى حيث يتطلب القانون ذلك.',
          'لا يجوز استخدام الخدمة في أي غرض غير قانوني، أو لمحاولة الوصول إلى بيانات عيادة أخرى.',
        ],
      },
      {
        heading: 'الاشتراك والدفع',
        paragraphs: [
          'تشترك العيادات شهريًا أو سنويًا بالسعر المتفق عليه مع Eyadix. فترة التجربة، إن وُجدت، مجانية للمدة المتفق عليها. وإذا لم يُجدَّد الاشتراك، قد يُوقف الدخول.',
        ],
      },
      {
        heading: 'التوافر والنسخ الاحتياطي',
        paragraphs: [
          'نعمل على أن تبقى الخدمة متاحة وأن تُحفظ نسخ احتياطية من البيانات، لكن لا يمكننا ضمان عدم انقطاعها أبدًا. خلال فترة التجربة، يُنصح أن تحتفظ العيادة بسجلاتها السابقة بالتوازي.',
        ],
      },
      {
        heading: 'إنهاء الخدمة',
        paragraphs: [
          'يمكن للعيادة التوقف في أي وقت وطلب نسخة من بياناتها. ويحق لنا إيقاف أي حساب يخالف هذه الشروط.',
        ],
      },
      {
        heading: 'التعديلات',
        paragraphs: ['قد نحدّث هذه الشروط، ويوضح التاريخ بالأسفل آخر نسخة. استمرارك في الاستخدام يعني موافقتك على التحديث.'],
      },
    ],
  },
}

export function legalDocument(kind: LegalKind, language: string): LegalDocument {
  return (language.startsWith('ar') ? ar : en)[kind]
}
