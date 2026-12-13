export type HamzaReview = {
  id: string
  name: string
  date: string
  text: string
  reviews?: number
  likes?: number
  edited?: boolean
  color?: string
}

export const hamzaReviews: HamzaReview[] = [
  {
    id: 'sara-salem',
    name: 'Sara Salem',
    date: '2026-12-09',
    reviews: 4,
    color: '#c2185b',
    text: 'دكتور محترم جداا، بيتفهم المريض، وبيقرأ شكوته ما بين السطور، اعطاني حافز رائع للمضي قدما وتفهم مشكلتي وكتبلي على حل دوائي ليساعدني على التعافي السريع بجانب الجلسات. شكرا من القلب وربنا يفتح عليه من علمه وينور بصيرته دايما لما فيه الخير لمرضاه.',
  },
  {
    id: 'maha',
    name: 'maha eldesoky',
    date: '2026-09-13',
    reviews: 1,
    edited: true,
    color: '#8d6e63',
    text: 'اشطر دكتور نفسي اخلاق عاليه واحترام لأبعد حد سعر كشفه مقارنة ب انه استشاري اول يعتبر قليل اوي ومستغربة انه مش بيطلب اكتر ودا بيدل علي كرم اخلاقه وانه عمره ما كان مادي، ربنا يكرمه ويوفقه',
  },
  {
    id: 'jannah',
    name: 'Jannah tamer Mohammed',
    date: '2026-07-13',
    reviews: 1,
    color: '#ef6c00',
    text: 'دكتور محمد حمزه من احسن الدكاترة النفسيين بالإسكندرية دكتور ممتاز و مستمع جيد محترف و خلوق ويتابع الحاله بدقه و يهتم بالتفاصيل يمنح المريض الثقه بالنفس واسلوبه هادئ و مطمئن لذلك تكون الجلسة مريحة خالية من اي توتر والعيادة هادئة و مريحة نفسيا كما انه يكتب الادويه في اضيق الحدود كما تحتاج الحاله بالظبط بيكتب الادويه الامنه و فى نفس الوقت ذات تأثير ايجابى فى تحسن حالتي مكنتش متخيلة ان التحسن هيكون بالسرعه دى بجد له منى كل الشكر و التقدير و انصح به بشده',
  },
  {
    id: 'infrxted',
    name: 'Infrxted .X',
    date: '2026-07-13',
    reviews: 3,
    likes: 2,
    color: '#37474f',
    text: 'BEST PSYCHIATRIST IN ALEXANDRIA., i love him so much, the word love is an understatement, this person saved my life, i genuinely love him more than any of my friends, rabena yekremo',
  },
  {
    id: 'fatma',
    name: 'Fatma Fathy',
    date: '2026-06-13',
    reviews: 11,
    likes: 3,
    color: '#689f38',
    text: 'مستمع جيد وفاهم كويس الحالة والعيادة مريحه',
  },
  {
    id: 'slambo',
    name: 'Slambo',
    date: '2026-06-13',
    reviews: 3,
    likes: 5,
    color: '#212121',
    text: 'من أجمل الخطوات اللي عملتها في حياتي وأنصح اي حد يجي بدون تردد دكتور محمد مستمع ممتاز وبديلك وقتك كله واستاذة رضوى شاطرة اوي والجلسات معاها جميلة جدا الاستقبال كمان محترمين وناس زي القمر العيادة تحفة جدا ومواصل معاهم للنهاردة',
  },
  {
    id: 'mirna',
    name: 'Mirna Khaled',
    date: '2026-06-13',
    reviews: 4,
    likes: 1,
    color: '#33691e',
    text: 'I highly recommend this doctor. He is professional, knowledgeable, and genuinely cares about his patients. Thanks to his support and treatment, I have seen a significant improvement in my condition and feel much better. He always listens carefully and takes the time to explain everything clearly. I am very grateful for his help and would not hesitate to recommend him to others.',
  },
  {
    id: 'sif',
    name: 'sif elkateb',
    date: '2026-05-13',
    reviews: 1,
    likes: 2,
    color: '#5f6368',
    text: 'Very positive experience with dr mohamed. He\'s a great listener, thoughtful, and made me feel comfortable and understood throughout the sessions',
  },
  {
    id: 'roheya',
    name: 'روحية س',
    date: '2026-04-28',
    text: 'بالنسبة لأول زيارة كويسة',
  },
  {
    id: 'visitor-19',
    name: 'زائر',
    date: '2026-04-07',
    text: 'اولا مره اروح لدكتور نفسي بس كان مستمع جيد ولماح ووجهني لاخصائي نفسي في العيادة عنده اتابع معاه وشرح لي كل الامور وخطة العلاج ببساطة وعطاني امل',
  },
  {
    id: 'visitor-16',
    name: 'زائر',
    date: '2025-12-30',
    text: 'دكتور شاطر اوي قعد معايا أنا وبنتي وكان بيسمعنا بكل تركيز ومحسناش اننا متوترين أبدا حتي كنت قلقانة ان بنتي متجبش تروح تاني بس بالعكس هو حبها انها بقت مستنيا معاد السيشن وطبعا استاذ عبدالرحمن الاخصائي النفسي الي هيكمل مع بنتي الجلسات كان كلو ذوق وبجد شكرا جدا وان شاء الله الشفاء يكون علي ايديهم انصح اي حد بيفكر يروح بجد خد الخطوة وانت مطمن ومش هتندم لو اخدتها انت او ابنك مع دكتور حمزة',
  },
  {
    id: 'yehia',
    name: 'يحيي احمد محمد',
    date: '2025-12-13',
    reviews: 1,
    likes: 6,
    color: '#8b1e2d',
    text: 'من الأطباء المحترمين جدا ومستمع جيد للمريض',
  },
  {
    id: 'youssef',
    name: 'يوسف ع',
    date: '2025-10-22',
    text: 'العياده مريحه جدا بتهدي الأعصاب بصراحه الدكتور جميل جميل ماشاء الله مريح جدا أنا كنت رايحه ب ابني ٨ سنين ونصف سمعني كويس اوي اوي وبعدها قعد مع ابني لوحدهم ابني خارج مبسوط والدكتور حلل الموضوع كله ف مفيش بصراحه هو مستمع جيد جدا جدا ل درجه إني نفسي أنا شخصيا اروح له بس للأسف بعيد شويه عني بس عموما انصح اي حد كبير او عنده طفل محتاج مساعده يروح ل دكتور حمزه من غير تفكير شكرا جدا دكتور حمزه',
  },
  {
    id: 'serag',
    name: 'سراج ا',
    date: '2025-10-13',
    text: 'انسان قبل ما يكون دكتور محترم وشاطر واميين',
  },
  {
    id: 'visitor-sep',
    name: 'زائر',
    date: '2025-09-07',
    text: 'طبيب ممتاز ومتطور جدا ماشاء الله عليه',
  },
  {
    id: 'gehan',
    name: 'جيهان ع',
    date: '2025-08-25',
    text: 'الدكتور ممتاز فعلا ومستمع جيد بيسال على التاريخي المرضي بدقه ربنا يجيب الشفا على ايده',
  },
  {
    id: 'amira',
    name: 'أميرة ك',
    date: '2025-08-23',
    text: 'دكتور اكتر من ممتاز و شاطر وهادئ و متفهم جدا و مستمع جيد يتناقش في الوصول لحل مريح للحاله متعاون جدا سعدت جدا بأني تابعت معاه حاله ابنتي بارك الله فيك يا دكتور محمد حمزة والعياده مرتبه ونظيفه وانيقه وفريق عمل العيادة في منتهي الذوق والأدب والاحترام والجديه والنظام',
  },
  {
    id: 'nada',
    name: 'ندى م',
    date: '2025-08-20',
    text: 'دكتور ممتاز ومريح النفسية ويذكر ما تشعر بيه بيفهمك اوي ويراعى ربنا في شغله وفي العلاج بتاعه والعيادة حرفيا ممتازة اوي وجميلة والديكور رائع ومريح جدا للنفسية كمان طقم العمل كله ممتاز أنا فعلا مبسوطة جدا اني وصلت للدكتور ده فعلا ممتاز جدا جدا جدا لدرجة اني وديت ابني ليه وانا وابني متابعين معاه ربنا يجازيه خير الجزاء',
  },
  {
    id: 'visitor-aug',
    name: 'زائر',
    date: '2025-08-06',
    text: 'الدكتور مريح في التعامل، و بيسمع للأخر.',
  },
  {
    id: 'solafa',
    name: 'سلافه',
    date: '2025-07-20',
    text: 'دكتور روحه جميله مستمع رائع متفهم ومحترم',
  },
  {
    id: 'sara-m',
    name: 'سارة م',
    date: '2025-07-16',
    text: 'دكتور محمد مستمع جيد متفهم جداا للحالة وبتكلم بوضوح عن خطه العلاج ومدته وحتى الآثار الجانبية. تجربة ممتازة وانصح بالتعامل معاه',
  },
  {
    id: 'menna',
    name: 'Mennatullah M',
    date: '2025-06-28',
    text: 'العيادة مريحة نفسيًا بشكل مُبهر و الأسيستنت بجد ودودة و متعاونة جدًا، أما د. محمد نفسه ف هو عرف التشخيص من أول ما دخلت، شاطر جدًا جدًا و مستمع من غير أي حكم أو ضغط و عرف كويس أوي أنا محتاجة إيه و أهم حاجة عنده إن المريض يكون بخير، و خارجة من السيشن حاسة إن بالفعل في فرق بسبب كلامه و تفهمه مع إن خطة العلاج لسة مابدأتش، مبسوطة جدًا جدًا إني روحت لدكتور محمد فعلًا الحمد لله إني إختارت د.محمد إنه يساعدني',
  },
  {
    id: 'ali',
    name: 'علي ص',
    date: '2025-06-22',
    text: 'دكتور ممتاز جدا',
  },
  {
    id: 'visitor-jun',
    name: 'زائر',
    date: '2025-06-21',
    text: 'الدكتور لطيف أوي وبيعرف يقول الي كنت محتاج أسمعه، بيسمع كويس وبيلم الجلسة كلها في الأخر ويفكرك بأهم النقط ومش بيخليك تحس إن الموضوع تافة ويتحل بسرعة بالعكس هو بيقولك تعمل إيه بالتفصيل مش مجرد كلام تشجيعي أو أوامر عشان المرة الجاية يسألك فيها.. بجد تحفة!',
  },
  {
    id: 'esraa',
    name: 'esraa e',
    date: '2025-06-17',
    text: 'الدكتور ممتاز جدا ومستمع جيد جدا تحس انك بتتكلم مع صديق ليك مش دكتور والصراحة انا اتحسنت جدا مع الادوية الي كتبها لي وربنا يجازيه كل خير',
  },
  {
    id: 'abdo',
    name: 'Abdo O',
    date: '2025-06-05',
    text: 'Doctor very nice person and easily going, since first i talked with him i felt so much relieve and understanding, definitely recommended',
  },
  {
    id: 'nehal',
    name: 'نهال ع',
    date: '2025-05-19',
    text: 'مدة الانتظار طالت بسبب خطأ مني أن لم اكد الحجز تليفونيا الدكتور انسان هادي مستمع جيد جدا مريح جدا',
  },
  {
    id: 'emad',
    name: 'Emad',
    date: '2025-05-06',
    color: '#5e35b1',
    text: 'A great listener, non-judgemental even with what would be considered taboos. Doesn\'t impose his beliefs on you no matter what. Remember though he\'s a psychiatrist, medication will probably be his first line of treatment. Overall as a psychiatrist he is more than great!',
  },
  {
    id: 'karim',
    name: 'karim abd-elmonaem',
    date: '2023-12-13',
    reviews: 11,
    likes: 22,
    color: '#3e2723',
    text: 'من أفضل وأمهر أطباء الطب النفسي بالإسكندرية زوق وأدب وأحترام أخلاق عالية وتقدير ومستمع جيد ومتبني جيد للحالة ولا يهوي العلاجات الكثيرة وقادر علي تشخيص الحالة بدقة وأتقان وتحديد ومعرفة العلاج المناسب للحالة ودكتور ذكي يشعر بالحالة ولا يحجر علي المريض في عرض شكوته وتوضيح علته بجد بجد بجد بجد دكتور بروفشنل وأنصح به الجميع بدون تردد فهي شهادة حق أمام الله',
  },
]

const vezeetaIds = [
  'roheya',
  'visitor-19',
  'visitor-16',
  'youssef',
  'serag',
  'visitor-sep',
  'gehan',
  'amira',
  'nada',
  'visitor-aug',
  'solafa',
  'sara-m',
  'menna',
  'ali',
  'visitor-jun',
  'esraa',
  'abdo',
  'nehal',
]

export const vezeetaReviews = hamzaReviews.filter((review) => vezeetaIds.includes(review.id))
export const googleReviews = hamzaReviews.filter((review) => !vezeetaIds.includes(review.id))
