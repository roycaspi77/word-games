// More questions for Luli's English and Duvduv's area (added so that questions repeat less).
// Loaded after the original data files; everything is appended to their lists.
// Grammar lines: sentence with ___ | right | wrong ; wrong | why (Hebrew)
window.addLines = (list, topic, text) => text.trim().split('\n').forEach(line => {
  const [s, a, wrong, why] = line.split('|').map(x => x.trim());
  const w = wrong.split(';').map(x => x.trim());
  list.push(topic ? [topic, s, a, w, why] : [s, a, w, why]);
});

// ---------- Luli: grammar (A1) ----------
addLines(LE_GRAMMAR, 'there', `
There ___ a big tree in our garden. | is | are ; am | דבר אחד → There is
There ___ three bedrooms in my house. | are | is ; am | הרבה דברים → There are
___ there a bank near here? | Is | Are ; Does | שאלה על דבר אחד → Is there
___ there any apples in the box? | Are | Is ; Do | שאלה על הרבה דברים → Are there
There ___ any students in the classroom now. | aren't | isn't ; don't | שלילה + הרבה → There aren't
There ___ a computer in my room. | isn't | aren't ; doesn't | שלילה + דבר אחד → There isn't
There ___ some water in the bottle. | is | are ; have | water לא סופרים → There is
There ___ twelve months in a year. | are | is ; has | הרבה → There are
There ___ a new girl in our class. | is | are ; has | אחת → There is
How many chairs ___ there in the room? | are | is ; do | How many + רבים → are there
There ___ two dogs in the yard. | are | is ; be | שני כלבים → There are
There ___ an egg on the plate. | is | are ; have | ביצה אחת → There is
Is there a pool here? – Yes, there ___. | is | are ; does | תשובה קצרה ל-Is there → Yes, there is
Are there any shops here? – No, there ___. | aren't | isn't ; don't | תשובה קצרה ל-Are there → No, there aren't
There ___ a lot of children at the park today. | are | is ; has | children הם רבים → There are
There ___ no milk in my coffee. | is | are ; have | milk לא סופרים → There is
There ___ people outside the door. | are | is ; was | people הם רבים → There are
`);
addLines(LE_GRAMMAR, 'was', `
It ___ very cold last night. | was | were ; is | it בעבר → was
We ___ tired after the trip. | were | was ; are being | we בעבר → were
Where ___ you yesterday afternoon? | were | was ; did | you בעבר → were
The film ___ great! I loved it. | was | were ; are | דבר אחד בעבר → was
My parents ___ at work yesterday. | were | was ; is | הם (they) בעבר → were
___ she at the party last night? | Was | Were ; Did | she בעבר → was
I ___ in the fifth grade last year. | was | were ; am | I בעבר → was
They ___ not at home on Friday. | were | was ; did | they בעבר → were
The shops ___ closed yesterday. | were | was ; is | רבים בעבר → were
Dana ___ sick last week, so she stayed at home. | was | were ; did | she בעבר → was
You ___ very funny in the show last night! | were | was ; did | you בעבר → were (גם כשמדברים לאדם אחד)
The test ___ easy. Everybody got 100. | was | were ; did | דבר אחד בעבר → was
My shoes ___ wet after the rain. | were | was ; did | shoes הם רבים → were
Were you late? – No, I ___. | wasn't | weren't ; didn't | תשובה קצרה עם I → wasn't
Was the soup hot? – Yes, it ___. | was | were ; did | תשובה קצרה עם it → was
Tom and I ___ in the same team last year. | were | was ; am | Tom and I = we → were
There ___ a lot of snow last winter. | was | were ; did | snow לא סופרים, בעבר → was
`);
addLines(LE_GRAMMAR, 'comp', `
A train is ___ than a bus. | faster | fast ; fastest | than → השוואה בין שניים: er
Mount Everest is the ___ mountain in the world. | highest | higher ; high | הכי → the ...est
My sister is ___ than me. She is only four. | younger | young ; youngest | than → younger
This is the ___ cake I have ever eaten! | best | better ; good | good → better → the best
Math is ___ than art for me. | more difficult | difficulter ; most difficult | מילה ארוכה → more ... than
Winter is ___ than summer. | colder | cold ; coldest | than → colder
Who is the ___ student in your class? | tallest | taller ; tall | הכי → the tallest
My old phone was ___ than my new one. | smaller | small ; smallest | than → smaller
A lion is ___ than a cat. | stronger | strong ; strongest | than → stronger
The red dress is ___ than the blue one. | more beautiful | beautifuler ; most beautiful | מילה ארוכה → more ... than
This is the ___ question in the test. | easiest | easier ; easyest | y הופך ל-i: easy → the easiest
Dan is ___ than his brother. He makes everybody laugh. | funnier | funnyer ; funniest | y הופך ל-i: funny → funnier
My room is ___ than yours. | bigger | biger ; biggest | מכפילים את האות האחרונה: big → bigger
February is the ___ month of the year. | shortest | shorter ; short | הכי → the shortest
My new bike is ___ than my old one. I like it more! | better | gooder ; best | good → better than
`);
addLines(LE_GRAMMAR, 'can', `
Birds ___ fly. | can | can't ; cans | יכולת → can
A baby ___ drive a car. | can't | can ; cans | אין יכולת → can't
___ you play the piano? – Yes, I can. | Can | Do ; Are | שאלה על יכולת → Can you
She can ___ very well. | sing | sings ; singing | אחרי can הפועל בצורת הבסיס
My brother can ___ three languages. | speak | speaks ; to speak | אחרי can הפועל בלי s ובלי to
Can your dog swim? – No, it ___. | can't | doesn't ; isn't | תשובה קצרה ל-Can → can't
Can he cook? – Yes, he ___. | can | does ; is | תשובה קצרה ל-Can → can
A penguin is a bird, but it ___ fly. | can't | can ; isn't | אין יכולת → can't
___ I open the window, please? | Can | Do ; Am | בקשת רשות → Can I
I'm sorry, I ___ come today. I'm sick. | can't | can ; not can | לא יכול → can't
You ___ sit here. This chair is free. | can | can't ; are | מותר → can
We ___ see the stars at night, not in the day. | can | can't ; cans | אפשר → can
Can they ___ to the party? | come | comes ; coming | אחרי can + נושא: צורת הבסיס
He ___ reach the shelf. He is too short. | can't | can ; isn't | לא מצליח → can't
What can you ___? – I can dance. | do | does ; doing | אחרי can הפועל בצורת הבסיס
Snakes ___ walk. They have no legs. | can't | can ; aren't | אין יכולת → can't
Maya can ___ fast. She always wins. | run | runs ; ran | אחרי can הפועל בצורת הבסיס
___ you help me, please? | Can | Are ; Have | בקשת עזרה → Can you
`);
addLines(LE_GRAMMAR, 'wh', `
___ is your favorite color? – Blue. | What | Who ; Where | דבר → What
___ are my glasses? – On the table. | Where | When ; Who | מקום → Where
___ does the lesson start? – At nine o'clock. | When | Where ; Who | זמן → When
___ is that boy? – He's my cousin. | Who | When ; Where | אדם → Who
___ are you sad? – Because I lost my cat. | Why | What ; Who | תשובה עם Because → Why
___ many brothers do you have? – Two. | How | What ; Who | כמה → How many
___ much is this shirt? – Fifty shekels. | How | What ; Why | מחיר → How much
___ do you eat for breakfast? – Eggs and bread. | What | Where ; When | דבר → What
___ did you go to bed late? – Because I watched a film. | Why | Who ; What | סיבה → Why
___ is the weather today? – It's sunny. | How | Who ; When | איך מזג האוויר → How is
___ is your school? – It's next to the park. | Where | Who ; Why | מקום → Where
___ time is it? – It's half past four. | What | How ; When | What time – מה השעה
___ bag is this? – It's Dana's. | Whose | Who ; Where | של מי → Whose
___ do you feel? – I'm fine, thanks. | How | Who ; Where | איך → How
___ is the party? – On Saturday evening. | When | What ; Who | זמן → When
`);
addLines(LE_GRAMMAR, 'pron', `
My sister has a dog. ___ dog is very big. | Her | His ; She | של אחותי → her
We live in Haifa. ___ house is near the sea. | Our | We ; Us | שלנו → our
What is ___ name? – I'm Dan. | your | you ; yours | שלך → your
The cat is eating ___ food. | its | it's ; it | של בעל חיים → its (it's = it is)
My parents love ___ garden. | their | they ; them | שלהם → their
Mr. Levi is a teacher. ___ students like him. | His | He ; Her | של גבר → his
I have a brother. I play with ___ every day. | him | he ; his | אחרי with → him
Where are the children? I can't see ___. | them | they ; their | אחרי פועל → them
This is Noa. ___ is my best friend. | She | Her ; Hers | מי עושה → She
Can you help ___? We don't understand. | us | we ; our | אחרי פועל → us
Grandma is here! Give ___ a hug. | her | she ; hers | אחרי פועל → her
Tom lost ___ phone at school. | his | him ; he | של Tom → his
___ am eleven years old. | I | Me ; My | מי → I
Are these ___ books, Dana? | your | you ; you're | שלך → your (you're = you are)
Please listen to ___. I have something to tell you. | me | I ; my | אחרי to → me
The girls are happy because ___ won the game. | they | them ; their | מי ניצח → they
`);
addLines(LE_GRAMMAR, 'tense', `
I ___ my teeth every morning. | brush | am brushing ; brushes | every morning – הרגל; I → בלי s
My father ___ to work by train every day. | goes | go ; is going | every day – הרגל; he → goes
Be quiet, please. I ___ on the phone. | am talking | talk ; talks | קורה עכשיו → am + ing
We ___ a new car last month. | bought | buy ; buys | last month – עבר: buy → bought
She ___ like fish. | doesn't | don't ; isn't | שלילה עם she → doesn't
They ___ play tennis on Mondays. They play football. | don't | doesn't ; aren't | שלילה עם they → don't
What ___ you doing now? | are | do ; is | עכשיו: are you + ing
___ your brother play the guitar? | Does | Do ; Is | שאלה עם he → Does
I ___ see you at school yesterday. | didn't | don't ; wasn't | שלילה בעבר → didn't
Tomorrow we ___ visit the museum. | are going to | go to ; went to | תוכנית למחר → are going to
Listen! Somebody ___ at the door. | is knocking | knocks ; knock | Listen! – קורה עכשיו
The children ___ in the pool two hours ago. | swam | swim ; swims | ago – עבר: swim → swam
Dan usually ___ up at seven. | gets | get ; is getting | usually – הרגל; he → gets
___ you see the football match last night? | Did | Do ; Were | שאלה בעבר → Did
Next year I ___ study French. | am going to | going to ; went to | תוכנית לעתיד → am going to
`);
addLines(LE_GRAMMAR, 'article', `
There is ___ orange in my lunch box. | an | a ; two | orange מתחיל בצליל של תנועה → an
My mother is ___ doctor. | a | an ; many | doctor מתחיל בעיצור → a
We waited for ___ hour. | an | a ; two | ה-h לא נשמעת: hour נשמע כמו our → an
There are three ___ in the picture. | men | man ; mans | man → men (רבים לא רגיל)
Brush your ___! | teeth | tooths ; tooth | tooth → teeth (רבים לא רגיל)
I have two ___ and one brother. | sisters | sister ; sisteres | יותר מאחת → s
The ___ are on the bus. | boxes | boxs ; box | אחרי x מוסיפים es
She is wearing ___ old hat. | an | a ; two | old מתחיל בצליל של תנועה → an
We saw five ___ at the farm. | sheep | sheeps ; sheepes | sheep נשאר אותו דבר ברבים
I love ___! They are so cute. | babies | babys ; baby | עיצור + y → ies
Can I have ___ egg, please? | an | a ; three | egg מתחיל בצליל של תנועה → an
There are many ___ in this city. | women | womans ; woman | woman → women
It is ___ interesting book. | an | a ; many | interesting מתחיל בצליל של תנועה → an
He goes to ___ university in Tel Aviv. | a | an ; two | university נשמע כמו you, צליל של עיצור → a
My ___ are cold. I need socks. | feet | foots ; foot | foot → feet
We need two ___ for the salad. | tomatoes | tomatos ; tomato | tomato → tomatoes (es)
`);

// ---------- Luli: vocabulary. A 4th item gives the wrong options (needed when others could also fit) ----------
LE_VOCAB.push(
  ...`🚗 car|✈️ plane|🚂 train|🌳 tree|🌸 flower|🐘 elephant|🐄 cow|🐟 fish|🍎 apple|🍌 banana|🥕 carrot|🥚 egg|🍕 pizza|🍦 ice cream|☀️ sun|🌙 moon|⭐ star|🌈 rainbow|🎈 balloon|🎁 present|📚 books|✏️ pencil|🪑 chair|🚪 door|☂️ umbrella|👑 crown|🧦 socks|👖 trousers|🕷️ spider|🐸 frog`
    .split('|').map(x => ['pic', x.slice(0, x.indexOf(' ')), x.slice(x.indexOf(' ') + 1)]),
  ...`the meal you eat in the evening|dinner
a person who flies a plane|pilot
a person who helps sick animals|vet
the place where planes land and take off|airport
the day before Monday|Sunday
the first month of the year|January
the room where you sleep|bedroom
the room where you take a shower|bathroom
your father's brother|uncle
your uncle's son or daughter|cousin
you wear them on your hands when it is cold|gloves
the coldest season of the year|winter
the hottest season of the year|summer
a place where you see lions, monkeys and bears|zoo
you use it to open a locked door|key
a person who cooks in a restaurant|chef
the place where you watch films with many people|cinema
sixty minutes|hour
the twelfth month of the year|December
a hundred years|century
you look at yourself in it|mirror
the white thing that falls from the sky when it is very cold|snow
a very tall building with many floors|skyscraper
a person who puts out fires|firefighter
the part of your body you hear with|ear
a person who lives next to you|neighbor
the animal that gives us milk|cow
you sit on it and ride it in the desert|camel`.split('\n').map(x => ['def', ...x.split('|')]),
  ...`tall|short;up|down;day|night;black|white;first|last;start|finish;push|pull;win|lose;rich|poor;light (bag)|heavy;dry|wet;quiet|noisy;right (direction)|left;above|below;inside|outside;old (thing)|new;cheap|expensive;love|hate;near|far;question|answer;safe|dangerous;before|after;always|never;thin|thick;boring|interesting`
    .split(';').map(x => ['opp', ...x.split('|')]),
  ...`I wash my hands with ___ and water.|soap|shoes;bread
We have English ___ on Sunday and Tuesday.|lessons|kitchens;clouds
Please ___ the door. It's cold in here.|close|eat;sing
The baby is ___ because she is hungry.|crying|flying;cooking
My birthday is ___ May.|in|on;at
The lesson starts ___ eight o'clock.|at|in;on
We don't go to school ___ Saturday.|on|in;at
I'm ___. Can I have some water?|thirsty|purple;rainy
Turn ___ the light. I can't see anything.|on|in;at
He is afraid ___ spiders.|of|at;with
She plays basketball ___ her friends.|with|under;of
My bag is ___ the table, on the floor.|under|of;to
Don't ___ in class! The teacher is speaking.|talk|snow;rain
You need a ___ to travel to another country.|passport|spoon;pillow
We ___ pictures with my new camera.|took|drank;ate
I'm sorry I'm ___. The bus didn't come.|late|green;empty
Can you ___ me your pen, please?|give|sleep;swim
I ___ a shower every evening.|take|eat;read
There are 60 minutes in an ___.|hour|day;month
Be ___! The floor is wet.|careful|delicious;famous
We ___ up at seven in the morning.|get|sit;go
Open your books on ___ ten.|page|street;plate
I can't find my shoes. Can you help me ___ for them?|look|cook;listen
What ___ is it today? – It's Monday.|day|color;year
Dad is cooking dinner in the ___.|kitchen|garage;bathroom
The soup is too ___. Wait a minute before you eat it.|hot|young;tall
How ___ is this hat? – Twenty shekels.|much|many;long
I like chocolate, ___ I don't like cake.|but|because;or
She went to the doctor ___ she was sick.|because|but;or
Do you want tea ___ coffee?|or|but;because`.split('\n').map(x => { const [p, a, w] = x.split('|'); return ['fill', p, a, w.split(';')]; }),
);

// the first questions get fixed wrong options too: with more words around, a random one could also be right
Object.entries({
  teeth: ['shoes', 'books'], aunt: ['uncle', 'brother'], umbrella: ['apple', 'hour'], eat: ['wear', 'read'], from: ['at', 'of'],
  at: ['on', 'to'], take: ['eat', 'open'], quarter: ['minute', 'hour'], had: ['were', 'went'], week: ['month', 'day'],
}).forEach(([a, wrong]) => { const v = LE_VOCAB.find(x => x[0] === 'fill' && x[2] === a && !x[3]); if (v) v[3] = wrong; });

// ---------- Luli: sentence builder ----------
LE_SENTENCES.push(
  ['אני קמה בשבע בבוקר.', 'I get up at seven in the morning.'], ['אמא שלי עובדת בבית חולים.', 'My mother works in a hospital.'],
  ['אנחנו אוכלים ארוחת ערב ביחד.', 'We eat dinner together.'], ['הוא לא אוהב עגבניות.', 'He does not like tomatoes.'],
  ['יש שלושים תלמידים בכיתה שלי.', 'There are thirty students in my class.'], ['המורה שלי מאוד נחמדה.', 'My teacher is very nice.'],
  ['כמה אחים יש לך?', 'How many brothers do you have?'], ['מתי יום ההולדת שלך?', 'When is your birthday?'],
  ['הילדים משחקים בחוץ.', 'The children are playing outside.'], ['אתמול ראיתי סרט מצחיק.', 'Yesterday I saw a funny movie.'],
  ['אבא שלי יכול לבשל טוב מאוד.', 'My father can cook very well.'], ['הספר הזה מעניין מאוד.', 'This book is very interesting.'],
  ['היא נוסעת לבית הספר באוטובוס.', 'She goes to school by bus.'], ['החברה הכי טובה שלי גרה ליד הפארק.', 'My best friend lives near the park.'],
  ['למה אתה עצוב?', 'Why are you sad?'], ['אני צריכה מחברת חדשה.', 'I need a new notebook.'],
  ['בקיץ אנחנו הולכים לבריכה.', 'In summer we go to the pool.'], ['הם גרו בלונדון לפני שנתיים.', 'They lived in London two years ago.'],
  ['אחי הקטן ישן עכשיו.', 'My little brother is sleeping now.'], ['אפשר לפתוח את החלון?', 'Can I open the window?'],
  ['השיעור מתחיל בשעה תשע.', 'The lesson starts at nine.'], ['אני לא יכול למצוא את הטלפון שלי.', 'I cannot find my phone.'],
  ['פיצה היא האוכל האהוב עליי.', 'Pizza is my favorite food.'], ['היום קר יותר מאתמול.', 'Today is colder than yesterday.'],
);

// ---------- Luli: reading ----------
LE_READING.push(
  { title: 'A New Boy in Class', type: 'Story',
    paras: [
      'On Sunday morning, the teacher came into the classroom with a new boy. "This is Leo," she said. "He is from Brazil." Leo looked at the floor. He was very shy, and he didn\'t speak Hebrew well.',
      'At the break, Leo sat alone under a tree. Then a ball rolled to his feet. Leo stood up and started to play with it. He kicked it up in the air ten, twenty, thirty times! All the children stopped and looked at him.',
      '"Wow! Can you teach us?" asked Yoni. Leo smiled for the first time. That day the children taught Leo five new words in Hebrew, and he taught them how to play like a Brazilian. Now Leo has a lot of friends.',
    ],
    qs: [
      { t: 'mc', p: 1, q: 'Where is Leo from?', o: ['Brazil', 'Spain', 'Israel', 'France'] },
      { t: 'mc', p: 1, q: 'Why did Leo look at the floor?', o: ['He was shy', 'He lost his ball', 'He was angry', 'The floor was dirty'] },
      { t: 'mc', p: 2, q: 'Why did all the children look at Leo?', o: ['He was very good with the ball', 'He climbed a tree', 'He was crying', 'He sang a song'] },
      { t: 'word', p: 2, q: 'Find a word in paragraph 2 that means "without other people".', a: ['alone'] },
      { t: 'mc', p: 3, q: 'What did the children teach Leo?', o: ['Five words in Hebrew', 'A new game', 'A Brazilian song', 'How to climb'] },
      { t: 'mc', p: 3, q: 'How did Leo feel at the end of the day?', o: ['Happy', 'Tired and sad', 'Angry', 'Afraid'] },
    ] },
  { title: 'Chocolate Banana Shake', type: 'Recipe',
    paras: [
      'This cold drink is easy to make, and it is ready in five minutes. It is great for a hot summer day. The recipe is for two people.',
      'You need: two bananas, two cups of cold milk, two spoons of chocolate powder, one spoon of honey and some ice.',
      'First, cut the bananas into small pieces. Then put the bananas, the milk, the chocolate and the honey in a blender. Mix everything for one minute. Ask an adult to help you with the blender!',
      'Finally, put some ice in two tall glasses and pour the drink over it. Drink it immediately, because it is not so good after an hour. Do you want it sweeter? Add more honey.',
    ],
    qs: [
      { t: 'mc', p: 1, q: 'How many people is this recipe for?', o: ['Two', 'One', 'Four', 'Five'] },
      { t: 'mc', p: 2, q: 'Which of these do you NOT need?', o: ['Sugar', 'Honey', 'Milk', 'Ice'] },
      { t: 'mc', p: 3, q: 'What do you do first?', o: ['Cut the bananas', 'Mix everything', 'Put ice in the glasses', 'Add honey'] },
      { t: 'mc', p: 3, q: 'Why should you ask an adult to help?', o: ['To use the blender safely', 'To buy the milk', 'To drink the shake', 'To wash the glasses'] },
      { t: 'word', p: 4, q: 'Find a word in paragraph 4 that means "right now, without waiting".', a: ['immediately'] },
      { t: 'mc', p: 4, q: 'What can you do if you want a sweeter drink?', o: ['Add more honey', 'Add more ice', 'Wait an hour', 'Use fewer bananas'] },
    ] },
  { title: 'Amazing Octopuses', type: 'Information',
    paras: [
      'The octopus is one of the strangest animals in the sea. It has eight arms, three hearts and blue blood! It has no bones, so it can go into very small holes.',
      'Octopuses are also very clever. In one aquarium, an octopus learned to open a jar to get the food inside. In another place, an octopus called Inky left his tank at night and escaped to the sea through a pipe.',
      'When an octopus is in danger, it can change its color in less than a second and look like a rock or a plant. It can also shoot black ink into the water. The big fish can\'t see anything, and the octopus swims away.',
      'Most octopuses live alone and only for one or two years. They eat crabs and small fish, and they usually look for food at night.',
    ],
    qs: [
      { t: 'mc', p: 1, q: 'How many hearts does an octopus have?', o: ['Three', 'Eight', 'One', 'Two'] },
      { t: 'mc', p: 1, q: 'Why can an octopus go into small holes?', o: ['It has no bones', 'It has eight arms', 'It is very fast', 'It has blue blood'] },
      { t: 'word', p: 2, q: 'Find a word in paragraph 2 that means "ran away from a closed place".', a: ['escaped'] },
      { t: 'mc', p: 3, q: 'Why does an octopus shoot ink?', o: ['So the big fish can\'t see it', 'To catch crabs', 'To write', 'To change its color'] },
      { t: 'mc', p: 4, q: 'When do octopuses usually look for food?', o: ['At night', 'In the morning', 'At noon', 'All day'] },
      { t: 'mc', p: 0, q: 'What is the best other name for this text?', o: ['A clever and strange sea animal', 'How to cook fish', 'My trip to the aquarium', 'Dangerous sharks'] },
    ] },
  { title: 'Messages: The Surprise Party', type: 'Chat messages',
    paras: [
      'Gali: Hi everybody! Shira\'s birthday is on Thursday. I want to make a surprise party at my house. Can you all come at five o\'clock?',
      'Adam: Great idea! I can bring balloons and music. But I have a guitar lesson until five, so I will come at half past five.',
      'Rona: I can make a chocolate cake. Wait, is Shira allergic to nuts? Gali: Yes, she is! No nuts, please. Rona: OK, no problem.',
      'Gali: Thanks! I will tell Shira that we are going to do homework together. She must not know about the party. Please don\'t write about it in the class group! Adam: Don\'t worry. It\'s our secret.',
    ],
    qs: [
      { t: 'mc', p: 1, q: 'Where is the party?', o: ['At Gali\'s house', 'At Shira\'s house', 'At school', 'At the park'] },
      { t: 'mc', p: 2, q: 'Why will Adam come late?', o: ['He has a guitar lesson', 'He must buy balloons', 'He has homework', 'He lives far away'] },
      { t: 'mc', p: 3, q: 'Why does Rona ask about nuts?', o: ['She wants to make a safe cake for Shira', 'She loves nuts', 'She doesn\'t have nuts', 'She wants to buy a present'] },
      { t: 'mc', p: 4, q: 'What will Gali tell Shira?', o: ['That they are going to do homework', 'That there is a party', 'That Rona is sick', 'That she has a guitar lesson'] },
      { t: 'word', p: 4, q: 'Find a word in paragraph 4 that means "something other people must not know".', a: ['secret'] },
      { t: 'mc', p: 4, q: 'Why can\'t they write about the party in the class group?', o: ['Shira can see it there', 'The teacher will be angry', 'The group is closed', 'Nobody reads it'] },
    ] },
  { title: 'My Grandfather\'s Bakery', type: 'Personal text',
    paras: [
      'My grandfather has a small bakery in the old part of our city. He opened it fifty years ago, when he was only twenty-two. Every day he gets up at three o\'clock in the morning to make the bread.',
      'On school holidays I sometimes help him. I put the warm rolls in baskets and give the customers their change. I love the smell of fresh bread, but I don\'t love getting up so early!',
      'Last year a big supermarket opened across the street. My grandfather was worried, because bread is cheaper there. But his customers did not leave. "In the supermarket nobody knows my name," said one woman. "Here, your grandfather asks me how my children are."',
      'When I grow up, I want to work in the bakery too. Grandfather says I must finish school first.',
    ],
    qs: [
      { t: 'mc', p: 1, q: 'When did the grandfather open the bakery?', o: ['Fifty years ago', 'Twenty-two years ago', 'Last year', 'Three years ago'] },
      { t: 'mc', p: 2, q: 'What does the writer NOT like?', o: ['Getting up early', 'The smell of bread', 'The customers', 'School holidays'] },
      { t: 'word', p: 2, q: 'Find a word in paragraph 2 that means "people who buy things in a shop".', a: ['customers'] },
      { t: 'mc', p: 3, q: 'Why was the grandfather worried?', o: ['A cheaper shop opened near him', 'He was sick', 'His bread was bad', 'His oven was broken'] },
      { t: 'mc', p: 3, q: 'Why did the customers stay?', o: ['The grandfather is friendly and knows them', 'His bread is cheaper', 'The supermarket closed', 'He gives free bread'] },
      { t: 'mc', p: 4, q: 'What must the writer do before working in the bakery?', o: ['Finish school', 'Learn to drive', 'Buy a supermarket', 'Move to another city'] },
    ] },
);

// ---------- Duvduv: riddles [picture, word, riddle, group of riddles that could be confused] ----------
KIDS_RIDDLES.push(
  ['🍎', 'תַּפּוּחַ', 'אֲנִי פְּרִי עָגֹל וְאָדֹם. אֲנִי גָּדֵל עַל עֵץ.', 'fruit'],
  ['🍉', 'אֲבַטִּיחַ', 'אֲנִי יָרֹק מִבַּחוּץ וְאָדֹם מִבִּפְנִים.', 'fruit'],
  ['🥕', 'גֶּזֶר', 'אֲנִי כָּתֹם. הָאַרְנָב אוֹהֵב לֶאֱכֹל אוֹתִי.'],
  ['🥚', 'בֵּיצָה', 'הַתַּרְנְגֹלֶת מְטִילָה אוֹתִי.'],
  ['🍞', 'לֶחֶם', 'אוֹפִים אוֹתִי בַּתַּנּוּר, וְעוֹשִׂים מִמֶּנִּי כָּרִיךְ.', 'sweet'],
  ['🦁', 'אַרְיֵה', 'אֲנִי מֶלֶךְ הַחַיּוֹת. יֵשׁ לִי רַעְמָה.'],
  ['🐒', 'קוֹף', 'אֲנִי קוֹפֵץ מֵעֵץ לְעֵץ וְאוֹכֵל בָּנָנוֹת.'],
  ['🐸', 'צְפַרְדֵּעַ', 'אֲנִי יְרֻקָּה וְקוֹפֶצֶת. אֲנִי אוֹמֶרֶת: קְוָה קְוָה!', 'water'],
  ['🐑', 'כֶּבֶשׂ', 'יֵשׁ לִי צֶמֶר לָבָן. אֲנִי אוֹמֵר: מֶה!'],
  ['🐓', 'תַּרְנְגוֹל', 'אֲנִי מֵעִיר אֶת כֻּלָּם בַּבֹּקֶר: קוּקוּרִיקוּ!'],
  ['🦋', 'פַּרְפַּר', 'הָיִיתִי זַחַל, וְעַכְשָׁו יֵשׁ לִי כְּנָפַיִם צִבְעוֹנִיּוֹת.'],
  ['🐌', 'חִלָּזוֹן', 'אֲנִי קָטָן וְאִטִּי מְאוֹד. יֵשׁ לִי קוֹנְכִיָּה עַל הַגַּב.', 'water'],
  ['🚗', 'מְכוֹנִית', 'יֵשׁ לִי אַרְבָּעָה גַּלְגַּלִּים. אֲנִי נוֹסַעַת בַּכְּבִישׁ.', 'drive'],
  ['🚂', 'רַכֶּבֶת', 'אֲנִי נוֹסַעַת עַל פַּסִּים וְעוֹצֶרֶת בַּתַּחֲנָה.', 'drive'],
  ['🚢', 'אֳנִיָּה', 'אֲנִי גְּדוֹלָה וּמַפְלִיגָה בַּיָּם.', 'water'],
  ['📖', 'סֵפֶר', 'יֵשׁ בִּי דַּפִּים וְסִפּוּרִים. קוֹרְאִים אוֹתִי.'],
  ['🛏️', 'מִטָּה', 'יְשֵׁנִים עָלַי בַּלַּיְלָה.'],
  ['⚽', 'כַּדּוּר', 'אֲנִי עָגֹל. בּוֹעֲטִים בִּי וּמַבְקִיעִים גּוֹל!'],
  ['📞', 'טֶלֶפוֹן', 'אֲנִי מְצַלְצֵל, וּמְדַבְּרִים אִתִּי.'],
  ['🌈', 'קֶשֶׁת', 'אֲנִי בַּשָּׁמַיִם אַחֲרֵי הַגֶּשֶׁם. יֵשׁ לִי הַרְבֵּה צְבָעִים.', 'sky'],
  ['🌵', 'קַקְטוּס', 'יֵשׁ לִי קוֹצִים, וַאֲנִי גָּדֵל בַּמִּדְבָּר.'],
  ['🎈', 'בָּלוֹן', 'מְנַפְּחִים אוֹתִי. אִם דּוֹקְרִים אוֹתִי, אֲנִי מִתְפּוֹצֵץ!'],
  ['👓', 'מִשְׁקָפַיִם', 'שָׂמִים אוֹתִי עַל הָאַף כְּדֵי לִרְאוֹת טוֹב.'],
  ['👑', 'כֶּתֶר', 'הַמֶּלֶךְ שָׂם אוֹתִי עַל הָרֹאשׁ.'],
);

// ---------- Duvduv: more English words ----------
KIDS_EN.numbers = { title: '🔢 מספרים', words: [
  ['one', 'וַואן', 'אַחַת', '1️⃣'], ['two', 'טוּ', 'שְׁתַּיִם', '2️⃣'], ['three', 'תְ\'רִי', 'שָׁלוֹשׁ', '3️⃣'], ['four', 'פוֹר', 'אַרְבַּע', '4️⃣'], ['five', 'פַייב', 'חָמֵשׁ', '5️⃣'],
  ['six', 'סִיקְס', 'שֵׁשׁ', '6️⃣'], ['seven', 'סֶבֶן', 'שֶׁבַע', '7️⃣'], ['eight', 'אֵייט', 'שְׁמוֹנֶה', '8️⃣'], ['nine', 'נַיְין', 'תֵּשַׁע', '9️⃣'], ['ten', 'טֶן', 'עֶשֶׂר', '🔟'],
] };
KIDS_EN.home = { title: '🏠 בבית ובכיתה', words: [
  ['house', 'הָאוּס', 'בַּיִת', '🏠'], ['door', 'דוֹר', 'דֶּלֶת', '🚪'], ['chair', "צֶ'ר", 'כִּסֵּא', '🪑'], ['bed', 'בֶּד', 'מִטָּה', '🛏️'],
  ['book', 'בּוּק', 'סֵפֶר', '📖'], ['pencil', 'פֶּנְסִיל', 'עִפָּרוֹן', '✏️'], ['bag', 'בֶּג', 'תִּיק', '🎒'], ['phone', 'פוֹן', 'טֶלֶפוֹן', '📱'],
  ['clock', 'קְלוֹק', 'שָׁעוֹן', '⏰'], ['key', 'קִי', 'מַפְתֵּחַ', '🔑'], ['ball', 'בּוֹל', 'כַּדּוּר', '⚽'], ['scissors', 'סִיזֶרְס', 'מִסְפָּרַיִם', '✂️'],
] };
KIDS_EN.body = { title: '👋 הגוף', words: [
  ['eye', 'אַיי', 'עַיִן', '👁️'], ['ear', 'אִיר', 'אֹזֶן', '👂'], ['nose', 'נוֹז', 'אַף', '👃'], ['mouth', 'מָאוּת\'', 'פֶּה', '👄'],
  ['tooth', 'טוּת\'', 'שֵׁן', '🦷'], ['tongue', 'טַאנְג', 'לָשׁוֹן', '👅'], ['hand', 'הֶנְד', 'יָד', '✋'], ['leg', 'לֶג', 'רֶגֶל', '🦵'], ['foot', 'פוּט', 'כַּף רֶגֶל', '🦶'],
] };
KIDS_EN.outside = { title: '🚗 בחוץ', words: [
  ['car', 'קָאר', 'מְכוֹנִית', '🚗'], ['bus', 'בַּאס', 'אוֹטוֹבּוּס', '🚌'], ['train', 'טְרֵיין', 'רַכֶּבֶת', '🚂'], ['plane', 'פְּלֵיין', 'מָטוֹס', '✈️'],
  ['bike', 'בַּיְיק', 'אוֹפַנַּיִם', '🚲'], ['ship', 'שִׁיפּ', 'אֳנִיָּה', '🚢'], ['sun', 'סַאן', 'שֶׁמֶשׁ', '☀️'], ['moon', 'מוּן', 'יָרֵחַ', '🌙'],
  ['star', 'סְטָאר', 'כּוֹכָב', '⭐'], ['rain', 'רֵיין', 'גֶּשֶׁם', '🌧️'], ['tree', 'טְרִי', 'עֵץ', '🌳'], ['flower', 'פְלָאוּאֶר', 'פֶּרַח', '🌸'],
] };
