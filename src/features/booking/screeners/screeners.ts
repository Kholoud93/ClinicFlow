/**
 * Short self-screening tests on the clinic's public site. Each is a published,
 * freely usable screening instrument; answers stay in the visitor's browser.
 * A result is never a diagnosis, only a sign that an assessment may help.
 */

export type Text = { ar: string; en: string }
export type Option = { label: Text; value: number }
export type Question = {
  text: Text
  /** Answer choices for this question when they differ from the test's. */
  options?: Option[]
  /** A "no" here ends the test (e.g. no traumatic event to ask about). */
  gate?: boolean
}
/** 0: nothing notable, 1: some signs, 2: clear signs, 3: strong signs. */
export type Level = 0 | 1 | 2 | 3
export type Outcome = { level: Level; score: number; max: number; band: Text; ended?: boolean }

export type Screener = {
  id: string
  instrument: string
  title: Text
  topic: Text
  stem: Text
  options: Option[]
  questions: Question[]
  /** Item (1-based) about self-harm, if any: any answer above 0 shows crisis help. */
  safetyItem?: number
  score: (answers: number[]) => Outcome
}

const t = (ar: string, en: string): Text => ({ ar, en })
const sum = (answers: number[]) => answers.reduce((total, value) => total + value, 0)

const frequency2w: Option[] = [
  { label: t('أبدًا', 'Not at all'), value: 0 },
  { label: t('عدة أيام', 'Several days'), value: 1 },
  { label: t('أكثر من نصف الأيام', 'More than half the days'), value: 2 },
  { label: t('كل يوم تقريبًا', 'Nearly every day'), value: 3 },
]
const yesNo: Option[] = [
  { label: t('نعم', 'Yes'), value: 1 },
  { label: t('لا', 'No'), value: 0 },
]

function banded(score: number, max: number, bands: Array<[number, Level, Text]>): Outcome {
  const [, level, band] = [...bands].reverse().find(([from]) => score >= from) ?? bands[0]
  return { score, max, level, band }
}

const phq9: Screener = {
  id: 'depression',
  instrument: 'PHQ-9',
  title: t('اختبار الاكتئاب', 'Depression test'),
  topic: t('الحزن، فقدان الاهتمام، النوم والطاقة', 'Low mood, loss of interest, sleep and energy'),
  stem: t('خلال الأسبوعين الماضيين، كم مرة عانيت من:', 'Over the last 2 weeks, how often have you been bothered by:'),
  options: frequency2w,
  safetyItem: 9,
  questions: [
    t('قلة الاهتمام أو المتعة في القيام بالأشياء', 'Little interest or pleasure in doing things'),
    t('الشعور بالحزن أو الاكتئاب أو اليأس', 'Feeling down, depressed, or hopeless'),
    t('صعوبة في النوم أو الاستمرار فيه، أو النوم أكثر من اللازم', 'Trouble falling or staying asleep, or sleeping too much'),
    t('الشعور بالتعب أو قلة الطاقة', 'Feeling tired or having little energy'),
    t('ضعف الشهية أو الإفراط في الأكل', 'Poor appetite or overeating'),
    t('الشعور بعدم الرضا عن نفسك، أو أنك فاشل أو خذلت نفسك أو أسرتك', 'Feeling bad about yourself, or that you are a failure or have let yourself or your family down'),
    t('صعوبة في التركيز على الأشياء، مثل القراءة أو مشاهدة التلفزيون', 'Trouble concentrating on things, such as reading or watching television'),
    t('البطء في الحركة أو الكلام لدرجة قد يلاحظها الآخرون، أو العكس: التململ وكثرة الحركة أكثر من المعتاد', 'Moving or speaking so slowly that other people could have noticed, or the opposite: being so fidgety or restless that you have been moving around a lot more than usual'),
    t('أفكار بأنه من الأفضل لو كنت ميتًا، أو أفكار بإيذاء نفسك بأي شكل', 'Thoughts that you would be better off dead, or of hurting yourself in some way'),
  ].map((text) => ({ text })),
  score: (answers) => banded(sum(answers), 27, [
    [0, 0, t('أعراض قليلة جدًا', 'Minimal symptoms')],
    [5, 1, t('أعراض بسيطة', 'Mild symptoms')],
    [10, 2, t('أعراض متوسطة', 'Moderate symptoms')],
    [15, 3, t('أعراض متوسطة إلى شديدة', 'Moderately severe symptoms')],
    [20, 3, t('أعراض شديدة', 'Severe symptoms')],
  ]),
}

const gad7: Screener = {
  id: 'anxiety',
  instrument: 'GAD-7',
  title: t('اختبار القلق', 'Anxiety test'),
  topic: t('القلق المستمر، التوتر وصعوبة الاسترخاء', 'Ongoing worry, tension and trouble relaxing'),
  stem: t('خلال الأسبوعين الماضيين، كم مرة عانيت من:', 'Over the last 2 weeks, how often have you been bothered by:'),
  options: frequency2w,
  questions: [
    t('الشعور بالتوتر أو القلق أو العصبية', 'Feeling nervous, anxious, or on edge'),
    t('عدم القدرة على إيقاف القلق أو التحكم فيه', 'Not being able to stop or control worrying'),
    t('القلق الزائد بشأن أمور مختلفة', 'Worrying too much about different things'),
    t('صعوبة في الاسترخاء', 'Trouble relaxing'),
    t('عدم الاستقرار لدرجة يصعب معها الجلوس بهدوء', 'Being so restless that it is hard to sit still'),
    t('سرعة الانزعاج أو الغضب', 'Becoming easily annoyed or irritable'),
    t('الشعور بالخوف كأن شيئًا سيئًا جدًا قد يحدث', 'Feeling afraid, as if something awful might happen'),
  ].map((text) => ({ text })),
  score: (answers) => banded(sum(answers), 21, [
    [0, 0, t('قلق قليل جدًا', 'Minimal anxiety')],
    [5, 1, t('قلق بسيط', 'Mild anxiety')],
    [10, 2, t('قلق متوسط', 'Moderate anxiety')],
    [15, 3, t('قلق شديد', 'Severe anxiety')],
  ]),
}

const asrsOptions: Option[] = [
  { label: t('أبدًا', 'Never'), value: 0 },
  { label: t('نادرًا', 'Rarely'), value: 1 },
  { label: t('أحيانًا', 'Sometimes'), value: 2 },
  { label: t('غالبًا', 'Often'), value: 3 },
  { label: t('دائمًا تقريبًا', 'Very often'), value: 4 },
]
// The answer from which each item counts (Sometimes for the first three, Often for the rest).
const asrsFrom = [2, 2, 2, 3, 3, 3]

const asrs: Screener = {
  id: 'adhd',
  instrument: 'ASRS v1.1',
  title: t('اختبار فرط الحركة وتشتت الانتباه للبالغين', 'Adult ADHD test'),
  topic: t('التركيز، التنظيم، النسيان وكثرة الحركة', 'Focus, organisation, forgetfulness and restlessness'),
  stem: t('خلال الستة أشهر الماضية، كم مرة:', 'Over the past 6 months, how often:'),
  options: asrsOptions,
  questions: [
    t('تجد صعوبة في إنهاء التفاصيل الأخيرة لمهمة ما بعد أن تنتهي من الأجزاء الصعبة منها؟', 'Do you have trouble wrapping up the final details of a project, once the challenging parts have been done?'),
    t('تجد صعوبة في ترتيب الأمور عندما تقوم بمهمة تحتاج إلى تنظيم؟', 'Do you have difficulty getting things in order when you have to do a task that requires organisation?'),
    t('تواجه مشكلة في تذكّر المواعيد أو الالتزامات؟', 'Do you have problems remembering appointments or obligations?'),
    t('عندما تكون لديك مهمة تحتاج إلى تفكير كثير، تتجنب البدء فيها أو تؤجلها؟', 'When you have a task that requires a lot of thought, do you avoid or delay getting started?'),
    t('تتململ أو تحرك يديك أو قدميك عندما يكون عليك الجلوس لفترة طويلة؟', 'Do you fidget or squirm with your hands or feet when you have to sit down for a long time?'),
    t('تشعر بنشاط زائد ورغبة ملحّة في فعل أشياء، كأن بداخلك محركًا لا يتوقف؟', 'Do you feel overly active and compelled to do things, like you were driven by a motor?'),
  ].map((text) => ({ text })),
  score: (answers) => {
    const count = answers.filter((value, index) => value >= asrsFrom[index]).length
    return count >= 4
      ? { score: count, max: 6, level: 2, band: t('إجاباتك تتوافق مع أعراض فرط الحركة وتشتت الانتباه لدى البالغين', 'Your answers are consistent with symptoms of adult ADHD') }
      : { score: count, max: 6, level: count >= 2 ? 1 : 0, band: t('إجاباتك لا تشير بوضوح إلى فرط الحركة وتشتت الانتباه', 'Your answers do not clearly point to ADHD') }
  },
}

const agreeOptions: Option[] = [
  { label: t('أوافق تمامًا', 'Definitely agree'), value: 3 },
  { label: t('أوافق إلى حد ما', 'Slightly agree'), value: 2 },
  { label: t('لا أوافق إلى حد ما', 'Slightly disagree'), value: 1 },
  { label: t('لا أوافق تمامًا', 'Definitely disagree'), value: 0 },
]
// Items that count when agreed with; the rest count when disagreed with.
const aqAgree = [1, 7, 8, 10]

const aq10: Screener = {
  id: 'autism',
  instrument: 'AQ-10',
  title: t('اختبار سمات التوحد للبالغين', 'Adult autism test'),
  topic: t('التواصل الاجتماعي، التفاصيل والاهتمامات', 'Social communication, detail and interests'),
  stem: t('إلى أي مدى تنطبق عليك هذه العبارة؟', 'How much does this statement apply to you?'),
  options: agreeOptions,
  questions: [
    t('كثيرًا ما ألاحظ أصواتًا خفيفة لا يلاحظها غيري', 'I often notice small sounds when others do not'),
    t('عادةً أركّز على الصورة الكاملة أكثر من التفاصيل الصغيرة', 'I usually concentrate more on the whole picture, rather than the small details'),
    t('من السهل عليّ أن أقوم بأكثر من شيء في الوقت نفسه', 'I find it easy to do more than one thing at once'),
    t('إذا قاطعني شيء، أستطيع العودة بسرعة إلى ما كنت أفعله', 'If there is an interruption, I can switch back to what I was doing very quickly'),
    t('من السهل عليّ أن أفهم المعنى غير المباشر فيما يقوله الآخرون', "I find it easy to 'read between the lines' when someone is talking to me"),
    t('أعرف كيف أُدرك أن الشخص الذي يستمع إليّ بدأ يشعر بالملل', 'I know how to tell if someone listening to me is getting bored'),
    t('عندما أقرأ قصة، أجد صعوبة في فهم نوايا الشخصيات', "When I'm reading a story I find it difficult to work out the characters' intentions"),
    t('أحب جمع المعلومات عن أنواع الأشياء (مثل أنواع السيارات أو الطيور أو القطارات أو النباتات)', 'I like to collect information about categories of things (e.g. types of car, bird, train or plant)'),
    t('من السهل عليّ أن أعرف ما يفكر فيه شخص ما أو يشعر به بمجرد النظر إلى وجهه', 'I find it easy to work out what someone is thinking or feeling just by looking at their face'),
    t('أجد صعوبة في فهم نوايا الناس', "I find it difficult to work out people's intentions"),
  ].map((text) => ({ text })),
  score: (answers) => {
    const points = answers.filter((value, index) => (aqAgree.includes(index + 1) ? value >= 2 : value <= 1)).length
    return points >= 6
      ? { score: points, max: 10, level: 2, band: t('إجاباتك تشير إلى سمات قد تستحق تقييمًا متخصصًا للتوحد', 'Your answers suggest traits that may be worth a specialist autism assessment') }
      : { score: points, max: 10, level: points >= 4 ? 1 : 0, band: t('إجاباتك لا تشير بوضوح إلى سمات التوحد', 'Your answers do not clearly point to autistic traits') }
  },
}

const mdqProblem: Option[] = [
  { label: t('لا مشكلة', 'No problem'), value: 0 },
  { label: t('مشكلة بسيطة', 'Minor problem'), value: 1 },
  { label: t('مشكلة متوسطة', 'Moderate problem'), value: 2 },
  { label: t('مشكلة كبيرة', 'Serious problem'), value: 3 },
]

const mdq: Screener = {
  id: 'bipolar',
  instrument: 'MDQ',
  title: t('اختبار الاضطراب الوجداني ثنائي القطب', 'Bipolar disorder test'),
  topic: t('فترات من النشاط والطاقة والمزاج المرتفع', 'Periods of high mood, energy and activity'),
  stem: t('هل مرّت عليك فترة لم تكن فيها على طبيعتك و…', 'Has there ever been a period of time when you were not your usual self and…'),
  options: yesNo,
  questions: [
    ...[
      t('شعرت بأنك في حالة جيدة جدًا أو بنشاط زائد لدرجة أن الآخرين ظنوا أنك لست على طبيعتك، أو أن نشاطك الزائد أوقعك في مشكلات؟', 'You felt so good or so hyper that other people thought you were not your normal self, or you were so hyper that you got into trouble?'),
      t('كنت عصبيًا لدرجة أنك صرخت في الناس أو بدأت شجارًا أو جدالًا؟', 'You were so irritable that you shouted at people or started fights or arguments?'),
      t('شعرت بثقة في نفسك أكبر بكثير من المعتاد؟', 'You felt much more self-confident than usual?'),
      t('نمت أقل بكثير من المعتاد ولم تشعر بأنك تحتاج إلى النوم؟', "You got much less sleep than usual and found you didn't really miss it?"),
      t('كنت تتكلم أكثر بكثير أو أسرع من المعتاد؟', 'You were much more talkative or spoke much faster than usual?'),
      t('كانت الأفكار تتسارع في رأسك ولم تستطع تهدئة عقلك؟', "Thoughts raced through your head or you couldn't slow your mind down?"),
      t('كان انتباهك يتشتت بسهولة بما حولك لدرجة صعوبة التركيز أو الاستمرار فيما تفعله؟', 'You were so easily distracted by things around you that you had trouble concentrating or staying on track?'),
      t('كانت لديك طاقة أكثر بكثير من المعتاد؟', 'You had much more energy than usual?'),
      t('كنت أكثر نشاطًا بكثير أو تقوم بأشياء أكثر بكثير من المعتاد؟', 'You were much more active or did many more things than usual?'),
      t('كنت اجتماعيًا أكثر بكثير من المعتاد، كأن تتصل بأصدقائك في منتصف الليل مثلًا؟', 'You were much more social or outgoing than usual, for example, you telephoned friends in the middle of the night?'),
      t('كان اهتمامك بالجنس أكبر بكثير من المعتاد؟', 'You were much more interested in sex than usual?'),
      t('قمت بأشياء غير معتادة منك، أو قد يراها الآخرون مبالغًا فيها أو طائشة أو خطرة؟', 'You did things that were unusual for you or that other people might have thought were excessive, foolish, or risky?'),
      t('أوقعك إنفاق المال أنت أو أسرتك في مشكلات؟', 'Spending money got you or your family into trouble?'),
    ].map((text) => ({ text })),
    { text: t('إذا أجبت بـ«نعم» على أكثر من سؤال، هل حدث عدد منها في الفترة نفسها؟', 'If you answered yes to more than one of these, have several of them ever happened during the same period of time?') },
    {
      text: t('إلى أي حد سببت لك هذه الأمور مشكلات، مثل عدم القدرة على العمل، أو مشكلات أسرية أو مالية أو قانونية، أو الدخول في جدالات أو شجارات؟', 'How much of a problem did any of these cause you, like being unable to work, having family, money or legal troubles, or getting into arguments or fights?'),
      options: mdqProblem,
    },
  ],
  score: (answers) => {
    const yes = sum(answers.slice(0, 13))
    const together = answers[13] === 1
    const impact = answers[14] ?? 0
    if (yes >= 7 && together && impact >= 2) {
      return { score: yes, max: 13, level: 2, band: t('إجاباتك تستحق تقييمًا متخصصًا للاضطراب الوجداني ثنائي القطب', 'Your answers are worth a specialist assessment for bipolar disorder') }
    }
    return { score: yes, max: 13, level: yes >= 7 ? 1 : 0, band: t('إجاباتك لا تشير بوضوح إلى الاضطراب الوجداني ثنائي القطب', 'Your answers do not clearly point to bipolar disorder') }
  },
}

const pcptsd5: Screener = {
  id: 'ptsd',
  instrument: 'PC-PTSD-5',
  title: t('اختبار كرب ما بعد الصدمة', 'PTSD test'),
  topic: t('أثر حدث صادم أو مخيف مررت به', 'The impact of a frightening or traumatic event'),
  stem: t('في الشهر الماضي، هل:', 'In the past month, have you:'),
  options: yesNo,
  questions: [
    {
      gate: true,
      text: t(
        'أحيانًا يمر الناس بأحداث مخيفة أو مروّعة أو صادمة بشكل غير معتاد، مثل حادث خطير، أو اعتداء جسدي أو جنسي، أو حرب، أو كارثة طبيعية، أو رؤية شخص يُقتل أو يُصاب إصابة خطيرة، أو الوفاة المفاجئة لشخص عزيز. هل مررت بحدث من هذا النوع؟',
        'Sometimes things happen to people that are unusually or especially frightening, horrible, or traumatic, such as a serious accident, a physical or sexual assault, war, a natural disaster, seeing someone killed or seriously injured, or the sudden death of a loved one. Have you ever experienced this kind of event?',
      ),
    },
    ...[
      t('راودتك كوابيس عن الحدث، أو فكرت فيه دون أن ترغب في ذلك؟', 'Had nightmares about the event(s) or thought about the event(s) when you did not want to?'),
      t('حاولت جاهدًا ألا تفكر في الحدث، أو تجنبت مواقف تذكّرك به؟', 'Tried hard not to think about the event(s) or went out of your way to avoid situations that reminded you of the event(s)?'),
      t('كنت متيقظًا وحذرًا طوال الوقت، أو تفزع بسهولة؟', 'Been constantly on guard, watchful, or easily startled?'),
      t('شعرت بالتبلّد أو الانفصال عن الناس أو الأنشطة أو ما حولك؟', 'Felt numb or detached from people, activities, or your surroundings?'),
      t('شعرت بالذنب أو لم تستطع التوقف عن لوم نفسك أو الآخرين على الحدث أو على ما سببه من مشكلات؟', 'Felt guilty or unable to stop blaming yourself or others for the event(s) or any problems the event(s) may have caused?'),
    ].map((text) => ({ text })),
  ],
  score: (answers) => {
    if (answers[0] !== 1) return { score: 0, max: 5, level: 0, ended: true, band: t('هذا الاختبار يخص من مرّ بحدث صادم', 'This test is for people who have been through a traumatic event') }
    const count = sum(answers.slice(1))
    return count >= 3
      ? { score: count, max: 5, level: 2, band: t('إجاباتك تشير إلى أعراض قد تتوافق مع كرب ما بعد الصدمة', 'Your answers point to symptoms that may fit post-traumatic stress disorder') }
      : { score: count, max: 5, level: count >= 1 ? 1 : 0, band: t('إجاباتك لا تشير بوضوح إلى كرب ما بعد الصدمة', 'Your answers do not clearly point to PTSD') }
  },
}

const ociOptions: Option[] = [
  { label: t('أبدًا', 'Not at all'), value: 0 },
  { label: t('قليلًا', 'A little'), value: 1 },
  { label: t('بدرجة متوسطة', 'Moderately'), value: 2 },
  { label: t('كثيرًا', 'A lot'), value: 3 },
  { label: t('بشدة', 'Extremely'), value: 4 },
]

const ocir: Screener = {
  id: 'ocd',
  instrument: 'OCI-R',
  title: t('اختبار الوسواس القهري', 'OCD test'),
  topic: t('الأفكار المتكررة، التفقد، الترتيب والنظافة', 'Intrusive thoughts, checking, ordering and washing'),
  stem: t('خلال الشهر الماضي، إلى أي حد أزعجتك هذه التجربة؟', 'In the past month, how much has this experience distressed or bothered you?'),
  options: ociOptions,
  questions: [
    t('جمعت أشياء كثيرة لدرجة أنها أصبحت تعيقني', 'I have saved up so many things that they get in the way'),
    t('أتفقد الأشياء أكثر من اللازم', 'I check things more often than necessary'),
    t('أنزعج إذا لم تكن الأشياء مرتبة بشكل صحيح', 'I get upset if objects are not arranged properly'),
    t('أشعر بأنني مضطر للعدّ وأنا أقوم بالأشياء', 'I feel compelled to count while I am doing things'),
    t('أجد صعوبة في لمس شيء أعرف أن غرباء أو أشخاصًا معينين لمسوه', 'I find it difficult to touch an object when I know it has been touched by strangers or certain people'),
    t('أجد صعوبة في التحكم في أفكاري', 'I find it difficult to control my own thoughts'),
    t('أجمع أشياء لا أحتاج إليها', "I collect things I don't need"),
    t('أتفقد الأبواب والنوافذ والأدراج مرارًا', 'I repeatedly check doors, windows, drawers, etc.'),
    t('أنزعج إذا غيّر الآخرون ترتيب الأشياء الذي وضعته', 'I get upset if others change the way I have arranged things'),
    t('أشعر بأن عليّ تكرار أرقام معينة', 'I feel I have to repeat certain numbers'),
    t('أحيانًا أضطر إلى الاغتسال أو التنظيف لمجرد أنني أشعر بأنني ملوّث', 'I sometimes have to wash or clean myself simply because I feel contaminated'),
    t('تزعجني أفكار غير مرغوبة تدخل عقلي رغمًا عني', 'I am upset by unpleasant thoughts that come into my mind against my will'),
    t('أتجنب التخلص من الأشياء خوفًا من أن أحتاج إليها لاحقًا', 'I avoid throwing things away because I am afraid I might need them later'),
    t('أتفقد صنابير الغاز والمياه ومفاتيح الإضاءة مرارًا بعد إغلاقها', 'I repeatedly check gas and water taps and light switches after turning them off'),
    t('أحتاج أن تكون الأشياء مرتبة بطريقة معينة', 'I need things to be arranged in a particular way'),
    t('أشعر بأن هناك أرقامًا جيدة وأرقامًا سيئة', 'I feel that there are good and bad numbers'),
    t('أغسل يديّ أكثر وأطول من اللازم', 'I wash my hands more often and longer than necessary'),
    t('كثيرًا ما تراودني أفكار بغيضة وأجد صعوبة في التخلص منها', 'I frequently get nasty thoughts and have difficulty in getting rid of them'),
  ].map((text) => ({ text })),
  score: (answers) => {
    const total = sum(answers)
    return total >= 21
      ? { score: total, max: 72, level: 2, band: t('إجاباتك تشير إلى أعراض قد تتوافق مع الوسواس القهري', 'Your answers point to symptoms that may fit OCD') }
      : { score: total, max: 72, level: total >= 14 ? 1 : 0, band: t('إجاباتك لا تشير بوضوح إلى الوسواس القهري', 'Your answers do not clearly point to OCD') }
  },
}

const pssOptions: Option[] = [
  { label: t('أبدًا', 'Never'), value: 0 },
  { label: t('نادرًا', 'Almost never'), value: 1 },
  { label: t('أحيانًا', 'Sometimes'), value: 2 },
  { label: t('كثيرًا', 'Fairly often'), value: 3 },
  { label: t('كثيرًا جدًا', 'Very often'), value: 4 },
]
// Positively worded items, scored the other way round.
const pssReversed = [4, 5, 7, 8]

const pss10: Screener = {
  id: 'stress',
  instrument: 'PSS-10',
  title: t('اختبار الضغط النفسي', 'Stress test'),
  topic: t('ما تشعر به من ضغوط وقدرتك على التعامل معها', 'How stressed you feel and how well you are coping'),
  stem: t('خلال الشهر الماضي، كم مرة:', 'In the last month, how often have you:'),
  options: pssOptions,
  questions: [
    t('انزعجت بسبب شيء حدث بشكل غير متوقع؟', 'Been upset because of something that happened unexpectedly?'),
    t('شعرت بأنك غير قادر على التحكم في الأمور المهمة في حياتك؟', 'Felt that you were unable to control the important things in your life?'),
    t('شعرت بالتوتر والضغط؟', 'Felt nervous and stressed?'),
    t('شعرت بالثقة في قدرتك على التعامل مع مشكلاتك الشخصية؟', 'Felt confident about your ability to handle your personal problems?'),
    t('شعرت بأن الأمور تسير كما تريد؟', 'Felt that things were going your way?'),
    t('وجدت أنك لا تستطيع مواكبة كل ما عليك فعله؟', 'Found that you could not cope with all the things that you had to do?'),
    t('استطعت التحكم في مصادر الانزعاج في حياتك؟', 'Been able to control irritations in your life?'),
    t('شعرت بأنك مسيطر على الأمور؟', 'Felt that you were on top of things?'),
    t('غضبت بسبب أشياء خارجة عن سيطرتك؟', 'Been angered because of things that happened that were outside of your control?'),
    t('شعرت بأن الصعوبات تتراكم لدرجة أنك لا تستطيع التغلب عليها؟', 'Felt difficulties were piling up so high that you could not overcome them?'),
  ].map((text) => ({ text })),
  score: (answers) => {
    const total = sum(answers.map((value, index) => (pssReversed.includes(index + 1) ? 4 - value : value)))
    return banded(total, 40, [
      [0, 0, t('مستوى ضغط منخفض', 'Low stress')],
      [14, 1, t('مستوى ضغط متوسط', 'Moderate stress')],
      [27, 2, t('مستوى ضغط مرتفع', 'High stress')],
    ])
  },
}

const scoff: Screener = {
  id: 'eating',
  instrument: 'SCOFF',
  title: t('اختبار اضطرابات الأكل', 'Eating disorders test'),
  topic: t('الأكل، الوزن وصورة الجسم', 'Eating, weight and body image'),
  stem: t('أجب بنعم أو لا:', 'Answer yes or no:'),
  options: yesNo,
  questions: [
    t('هل تجعل نفسك تتقيأ لأنك تشعر بامتلاء مزعج؟', 'Do you make yourself sick because you feel uncomfortably full?'),
    t('هل تقلق من أنك فقدت السيطرة على كمية ما تأكله؟', 'Do you worry you have lost control over how much you eat?'),
    t('هل فقدت مؤخرًا أكثر من 6 كيلوجرامات خلال 3 أشهر؟', 'Have you recently lost more than 6 kg (one stone) in a 3-month period?'),
    t('هل ترى نفسك بدينًا بينما يقول الآخرون إنك نحيف جدًا؟', 'Do you believe yourself to be fat when others say you are too thin?'),
    t('هل تقول إن الطعام يسيطر على حياتك؟', 'Would you say that food dominates your life?'),
  ].map((text) => ({ text })),
  score: (answers) => {
    const yes = sum(answers)
    return yes >= 2
      ? { score: yes, max: 5, level: 2, band: t('إجاباتك تشير إلى احتمال وجود اضطراب في الأكل', 'Your answers suggest a possible eating disorder') }
      : { score: yes, max: 5, level: yes === 1 ? 1 : 0, band: t('إجاباتك لا تشير بوضوح إلى اضطراب في الأكل', 'Your answers do not clearly point to an eating disorder') }
  },
}

export const screeners: Screener[] = [phq9, gad7, asrs, aq10, mdq, pcptsd5, ocir, pss10, scoff]
