(function(root,factory){
  const layout=factory();
  if(typeof module==='object'&&module.exports)module.exports=layout;
  else root.WhPassageLayout=layout;
})(typeof window==='object'?window:null,()=>{
  'use strict';
  // Each pair matches both sides of a break that falls inside one source paragraph.
  // Derived from the existing Reasy text after checking the corresponding source.
  const continuations=new Set([
    " 'When I have finished eating,\u0000I will speak to you,' the Pira",
    " In 1893, the Mansfield family\u0000moved to Karori, a suburb of W",
    " Initially, the endosperm is a\u0000sweetish liquid, coconut water",
    " a strike. Previously, calling\u0000a strike was a judgment call o",
    " a total of 57 babies from two\u0000slightly different age groups ",
    " able to change the situation,\u0000we can still evaluate these ex",
    " amazing things,' she says. In\u0000experiments published last yea",
    " and develop the attributes of\u0000high performers — curiosity, p",
    " and unmanned space probes are\u0000becoming lighter, smaller and ",
    " average communication between\u0000parts of Gareyev's brain that ",
    " been observing — if they just\u0000say ‘I noted when the leaves c",
    " climate instability, explains\u0000Russell W Graham of the Denver",
    " example). Tennis has Hawk-Eye\u0000(for line calls, for example).",
    " expect if hunting drove these\u0000animals to extinction. Further",
    " far from being fulfilled. The\u0000construction of machines simul",
    " for something scientific — it\u0000empowers them,\" says Root.",
    " growing them locally requires\u0000adding all the emissions of ru",
    " huge generators of greenhouse\u0000gases. I don't much like the f",
    " is a code of sometimes strict\u0000rules: no loud parties after 1",
    " its brand, enliven morale and\u0000even raise the value of its st",
    " journalists report scientific\u0000developments on vital issues o",
    " major bone reformation in the\u0000following spring. If the mecha",
    " mole rats can live for almost\u000030 years and stay fit for near",
    " more likely to post uplifting\u0000messages ourselves. If we obse",
    " music come from the unfolding\u0000events of the music itself. Th",
    " obtain more climate data from\u0000areas close to the two great c",
    " of graphite exist in parts of\u0000China, which now produces most",
    " of waterfowl in North America\u0000will most probably drop signif",
    " out the truth they were often\u0000outraged with Cope, and one mu",
    " robot's strike zone seems too\u0000precise. Viola was once a majo",
    " seem somehow pressing to this\u0000age group. The worst possibili",
    " sightings of migratory birds,\u0000ecologists are using a wealth ",
    " solutions. Being aware of the\u0000close relationship between peo",
    " space to those elms that have\u0000survived independently. 'Somet",
    " support just about any theory\u0000at all'. Professor of Psycholo",
    " survey of how the larger area\u0000was settled in relation to sou",
    " teaching reading, a number of\u0000experiments have been carried ",
    " the date that his neighbour's\u0000magnolia tree flowered.",
    " the first Americans hunted to\u0000the extent necessary to cause ",
    " the ‘feel’ of the plates when\u0000they are flexed, and by the so",
    " wardrobes of the rich. It was\u0000considered a privilege to cook",
    " was tortured by empty debates\u0000over the relative intrinsic di",
    " were built over the next five\u0000years, reaching Moorgate in th",
    " who should be worried are the\u0000futurologists who believe in t",
    " with faces, while others have\u0000trouble with ordinary everyday",
    " would explain why it makes us\u0000more likely to look others in ",
    " ‘There is no reason why state\u0000housing should look cheap in m",
    ", and indeed many of the trees\u0000themselves, are around 200 yea",
    ", containing almost 70 musical\u0000instruments made of bird and d",
    ", they do so more quickly than\u0000monolingual people, reflecting",
    ". The primary purpose of these\u0000publications was to allow wome",
    "1863, writing, 'The numbers of\u0000this singular animal will spee",
    "933. He continued to refine it\u0000for the next 25 years.",
    "In this case the link time for\u0000communication between humans a",
    "Marsham records. He now spends\u0000much of his time following lea",
    "Other days can be hectic, with\u0000numerous life-threatening inci",
    "Planks used to build the outer\u0000hull were initially sewn toget",
    "Some problems stem from the\u0000esoteric nature of current res",
    "The human-machine relationship\u0000must evolve towards a closer c",
    "a revolving waltzer car at its\u0000resonance frequency it could s",
    "ability in the making of glass\u0000bottles, and many of the city'",
    "accustomed to the patterns set\u0000by electronic tools - accelera",
    "agues of insects. And this, he\u0000believes, can ease the financi",
    "ain size,' says Karen Russell,\u0000co-author of the report 'Where",
    "alapagos National Park liaison\u0000officer Godfrey Merlin, a visi",
    "among musicians, violin makers\u0000and scientists alike.",
    "arate individuals, independent\u0000of their parents. As such, one",
    "ard and others like him, it is\u0000obvious that the purpose of go",
    "areful process for identifying\u0000evolving social effects of tom",
    "arrives five days earlier than\u0000it did when the contest began.",
    "arry luminescent bacteria that\u0000protect them against predators",
    "at are advanced enough to beat\u0000humans at chess, but then goes",
    "ation rate in four of the five\u0000worst performing schools doubl",
    "ations grow. Any business that\u0000pursues its ends at the expens",
    "bier. The buildings themselves\u0000were also deteriorating and be",
    "c because deciding when leaves\u0000change colour is a more subjec",
    "can become overloaded and this\u0000can mean the time for construc",
    "ce them more economically. The\u0000stars of American business ten",
    "ch were in vibrant colors, and\u0000looked more youthful and playf",
    "cientific abilities of men and\u0000women. One of the more amusing",
    "could expect to find, but also\u0000an indication of how steep it ",
    "d back plates (or parts of the\u0000violin), which they test by ta",
    "d introduced into this channel\u0000of water could travel thousand",
    "d to reward employees who work\u0000faster more than those who wor",
    "dustry operating in a fiercely\u0000competitive global market wher",
    "e Cool Streets LA programme, a\u0000series of pilot projects, whic",
    "e Marshams continued compiling\u0000these notes for 211 years.",
    "e amounts of food at one time,\u0000probably an adaptation to comp",
    "e change was not on the tip of\u0000everybody's tongue, but this t",
    "e intrinsic differences in the\u0000scientific abilities of men an",
    "e knows that they're essential\u0000and that the job is far from o",
    "e mystified as to why only two\u0000birds survived out of 75 place",
    "e off the negative feelings we\u0000have about ourselves when we p",
    "e phytochromes to mercury in a\u0000thermometer. The warmer it is,",
    "economic or nostalgic price to\u0000impersonal retail and high-ris",
    "eement over whether boredom is\u0000always a low-energy, flat kind",
    "eep show towards their newborn\u0000lambs. It is also released by ",
    "elled to the United States and\u0000unsuccessfully offered them to",
    "ency, a child on a swing would\u0000go over the top of the swing's",
    "ending funerals burnt cinnamon\u0000to create a pleasant scent. Mo",
    "ental, social, and personality\u0000psychology cumulatively sugges",
    "er that year at his gallery on\u0000Fifth Avenue, New York City, w",
    "erage of 30% to 60%. Effective\u0000corporate citizenship initiati",
    "erested in learning from their\u0000hobby, though, so what we migh",
    "ers through the vast vacuum of\u0000space, cannot penetrate very f",
    "ery, lab analyses and so on to\u0000provide real-time data on the ",
    "es than with foreign ones, for\u0000example. According to De Dreu,",
    "ess prone to boredom. It seems\u0000those who bore easily face poo",
    "evelopment is what Housing New\u0000Zealand calls ‘intensive tenan",
    "f death in Florida manatees is\u0000boat strikes. However, laws in",
    "fferent regions of the Pacific\u0000Ocean have different calls.",
    "flicting predictions that only\u0000recently have been empirically",
    "gest that streaming results in\u0000better outcomes for students. ",
    "gram stimulated other European\u0000countries to launch similar pr",
    "h, and innovation that improve\u0000standards of living and social",
    "he says. 'The elm seemed to be\u0000part of rural England, but I r",
    "he walls of a summerhouse into\u0000Greek elegiacs. Young was intr",
    "hen returning to New York each\u0000winter to exhibit the new work",
    "hey need complete isolation to\u0000recover from the effects of th",
    "high-rise construction; boring\u0000architecture may take an emoti",
    "hological Association in 1915,\u0000he 'had never even studied a s",
    "hout replacing him or her. The\u0000word 'cobot', from ‘collaborat",
    "ians were carving and painting\u0000representations of themselves ",
    "ic shifts - such as the growth\u0000of farming settlements and the",
    "ifference, they believe, could\u0000help solve the problem of how ",
    "ility emphasises environmental\u0000and community stewardship.",
    "in a car that spins on its own\u0000axis. The car is on a huge pla",
    "increasing demand, spurred the\u0000search for new routes to Asia ",
    "ing information crucial to our\u0000understanding of climate. The ",
    "ing systems occasionally hit a\u0000resonance frequency. For examp",
    "intrinsically misleading. Many\u0000interpret the theory to mean t",
    "iod before being eaten, as the\u0000eggs are a food source for num",
    "ipped to help resolve and from\u0000which it can gain the greatest",
    "is investment will be to their\u0000competitive advantage. Despite",
    "ish how much each mason should\u0000be paid; to keep track of who ",
    "itive psychology follow in his\u0000tracks in rejecting as outmode",
    "iversity of Cambridge, UK. 'It\u0000underpins how we develop as in",
    "k forests are a resource which\u0000support local biodiversity, an",
    "last two major series — aerial\u0000views of rivers and expansive ",
    "ld is Leonardo da Vinci's Mona\u0000Lisa. Nearly everyone who goes",
    "le, better at reading emotions\u0000on others' faces and at commun",
    "lised parts for specific tasks\u0000or is more of a general-purpos",
    "llection like that of London’s\u0000National Gallery is housed in ",
    "llen tree. Patchiness helps to\u0000preserve diversity because cer",
    "lorida. When the ambient water\u0000temperature drops below 20°C, ",
    "ls how the scheme succeeded in\u0000attracting a great deal of att",
    "ls or leftover fuel that might\u0000lead to explosions. The interg",
    "ly irrelevant trend into one's\u0000core offerings sounds like it'",
    "ly operating practices extends\u0000well beyond sourcing. Stores a",
    "made its true push westward in\u0000751 AD when the Tang Dynasty w",
    "ments can significantly reduce\u0000risks for farmers by providing",
    "mmon ground from the livestock\u0000perspective and from the conse",
    "mpaigners articulate what they\u0000are for rather than only what ",
    "n from rubbing against thread,\u0000clothes or other beads. The pr",
    "n of business life will always\u0000be about building social conne",
    "n the reading brain because it\u0000implies choice. The story of t",
    "nd that frequent baby talk had\u0000dramatically boosted vocabular",
    "nd, subservient to intelligent\u0000information systems that repor",
    "neath the base of the pyramid,\u0000surrounded by a vast maze of l",
    "nes are now performed by human\u0000beings, sometimes with the aim",
    "ng is that while the number of\u0000human cells in the average per",
    "ng to be their life,' says Dan\u0000Macon, a shepherd with three g",
    "not be that useful.\" Measuring\u0000the onset of autumn can be par",
    "ntify traits that showed early\u0000emergence and strong genetic i",
    "nventions of Ancient China. In\u0000105 AD, under the Han Dynasty ",
    "o loosely describe a number of\u0000bovids that have followed diff",
    "obalisation of capital and the\u0000increasing use of automated tr",
    "of Art in London. In September\u00001921, he moved to London and b",
    "of agriculture and land use at\u0000the University of Bangor in Wa",
    "of four football fields and is\u000018 meters tall. A nine-meter-w",
    "of freezing the product in the\u0000package it was to be sold in. ",
    "om a state of equilibrium to a\u0000desirable ‘disorientation’. 'H",
    "on in general: not just visual\u0000data. In other words, it may s",
    "ona was not imported from Gaul\u0000(France) until around the firs",
    "ongest-living tortoises on the\u0000planet, weighing more than 400",
    "oorganisms such as viruses and\u0000fungi, living amid decomposing",
    "or a gym, and similarly brings\u0000them into contact with like-mi",
    "orrowdale, and assumed control\u0000of all the mines there during ",
    "ou name it. But what would the\u0000founders of these two institut",
    "ould form quickly. They looked\u0000at the work of Gerard Kuiper w",
    "ountainous pockets in southern\u0000Europe. There are thought to b",
    "our study is the first to show\u0000this happening in Madagascar, ",
    "out the true story. However, a\u0000real problem in the global war",
    "p pave the way for advances in\u0000science. If mutations prove be",
    "pending an enjoyable afternoon\u0000being shown around campus by a",
    "pulations around the world. In\u0000both developed and developing ",
    "r the evaporator coil and then\u0000this cooled air passed into an",
    "r water and how long it lasts,\u0000including particles, salinity,",
    "rban environments. The thermal\u0000insulation of homes in cold co",
    "rd to imagine many other kings\u0000marking the lowest point in th",
    "rely a dozen examples of stone\u0000points embedded in mammoth bon",
    "ring encouraged people to risk\u0000adventure on foreign oceans an",
    "ritten by emigrants already in\u0000Canada. Letters from trusted f",
    "rmation available, internalize\u0000the diversity of the world out",
    "rmation from an unmanned space\u0000mission is no less legitimate ",
    "roach that can be summed up as\u0000‘mix and match’. The first pri",
    "rom its head, you'd say it has\u0000a certain level of imagination",
    "rough has stated. 'But that is\u0000simply not true. You go there ",
    "s a movie actor, and sometimes\u0000he plays the good guy, and som",
    "s ago, there are now around 60\u0000million tonnes produced every ",
    "s and planners are finding new\u0000ways to adapt the mono-functio",
    "s are replacing. Crops vary in\u0000the degree to which they seque",
    "s around the world. These gave\u0000ordinary people the opportunit",
    "s better and the motivation to\u0000stay with the organization.' H",
    "s sound. Curious investigators\u0000have long been fascinated by s",
    "s that previously needed human\u0000judgement, such as reading leg",
    "s, but it reflects a time when\u0000laws in Germany and elsewhere ",
    "sed and the type of rock being\u0000excavated. The qanat construct",
    "self the subject of a national\u0000manhunt, with a huge sum offer",
    "serious intellectual debate or\u0000controversy.' Now, the landsca",
    "shrinking ice cover around the\u0000world, glacial archaeologists ",
    "sse Rissman, who runs a memory\u0000lab at UCLA. 'But the thing th",
    "st you could take comfort from\u0000the fact that the spin was tig",
    "t batting, to golf putting and\u0000football penalty taking. But d",
    "tal population had grown to 62\u0000birds. For the first time, the",
    "te catalogued the most popular\u0000driving routes in the country,",
    "that it was detected easily by\u0000receivers 3,200 kilometers awa",
    "the developmental ‘tasks’ that\u0000are part of the normal transit",
    "the genetic structure of polar\u0000bears with that of their close",
    "theast Asia to Africa and then\u0000across the Atlantic to the eas",
    "them. They predict that a cult\u0000of performance excellence will",
    "ths in the ocean can be pieced\u0000together into a map of global ",
    "tic Maori culture, and it made\u0000New Zealand one of the stronge",
    "ting, of course, usually helps\u0000public understanding. Journali",
    "titudes. Optimists became more\u0000extreme in their enthusiasm fo",
    "top-quality recommendations on\u0000the treatment of 12 cancers th",
    "ts, ferrets and weasels. There\u0000were about 200 individuals, an",
    "ual income and less employment\u0000stability. For every one-point",
    "uccess. Within a year, Swanson\u0000had sold 13 million TV dinners",
    "uch factors as achievement and\u0000recognition. Unlike extrinsic ",
    "ult to collect data on a large\u0000geographical scale without enl",
    "up the nearby hill to see some\u0000ruins that a local farmer, Mel",
    "urse over about six seconds on\u0000average, but its duration can ",
    "val of our favourite part. The\u0000question, of course, is what a",
    "ward-looking, which served the\u0000dual function of focusing atte",
    "y avoid the classic literature\u0000of the 19th and 20th centuries",
    "y creates expanding demand for\u0000business, as more human needs ",
    "y expelled the Portuguese from\u0000the island, thereby gaining co",
    "y in New York City, who points\u0000out that the relevant archaeol",
    "y repeating measurements along\u0000the same paths over time, scie",
    "y when exploring an unfamiliar\u0000set-up requiring scientific re"
  ]);
  const wrappedLines=new Set([
    " exactly like kampungs or wind\u0000towers or any other traditiona",
    "ble to climatologists. In this\u0000way, modern society continues ",
    "ed the use of sound to measure\u0000rainfall over the ocean. Monit",
    "estigations of those who, like\u0000Leonardo da Vinci, pursued the",
    "for our environment, they will\u0000have to suit us as well as the",
    "he rainfall type, ranging from\u0000drizzle to thunderstorms. By u",
    "listen to rain over the ocean,\u0000acoustically measuring not onl",
    "livestock. An early example of\u0000this is the Leicester sheep, a",
    "living in. They are social and\u0000psychological spaces, too. Fut",
    "ll patterns will contribute to\u0000understanding major climate ch",
    "ter as a ‘natural’ rain gauge,\u0000the measurement of rainfall ov"
  ]);
  // Checked against the printed Cambridge IELTS 17 editions.
  // These substitutions retain the positions used by Scanning and Decoder.
  const editions=[
    {
      // Cambridge IELTS 17, pp. 16–17
      prefix:"In the first half of the 1800s, London's population grew at an astonishing rate, and the",
      length:5457,
      changes:[
        [38,"'","’"], [371,"'","’"], [851,"'","’"], [1289,"'","’"], [1611,"'","’"],
        [1694,"'","’"], [1770,"-","–"], [2660,"'","‘"], [2674,"'","’"], [3039,"'","’"],
        [3227,"'","’"], [3970,"'","’"], [4161,"'","’"], [4176,"'","‘"], [4190,"'","’"],
        [4442,"'","’"], [4583,"'","’"], [5222,"'","‘"], [5236,"'","’"], [5422,"'","’"]
      ]
    },
    {
      // Cambridge IELTS 17, pp. 37–38
      prefix:"In late 1946 or early 1947, three Bedouin teenagers were tending their goats and sheep n",
      length:4789,
      changes:[
        [2490,"'","‘"], [2498,"'","’"], [2695,"-","–"], [3579,"\\"," "], [3807,"-","–"],
        [3828,"'","‘"], [3857,"'","’"], [3859,"-","–"], [3872,"'","‘"], [4038,"'","’"],
        [4329,"'","’"]
      ]
    },
    {
      // Cambridge IELTS 17, pp. 63–64
      prefix:"A. Palm oil is an edible oil derived from the fruit of the African oil palm tree, and is",
      length:5717,
      changes:[
        [1,"."," "], [147,"'","’"], [374,"-","–"], [420,"-","–"], [538,"'","‘"], [550,"'","’"],
        [600,"."," "], [991,"\n"," "], [992,"\n"," "], [1117,"."," "], [1510,"-","–"], [1611,"-","–"],
        [1682,"."," "], [1684,"'","‘"], [1755,"'","’"], [1835,"'","‘"], [1919,"'","’"], [1932,"'","’"],
        [2112,"'","’"], [2163,"'","‘"], [2166,"'","’"], [2279,"'","’"], [2397,"'","’"], [2401,"."," "],
        [2875,"."," "], [2912,"'","’"], [3128,"-","–"], [3181,"-","–"], [3547,"\n"," "], [3548,"\n"," "],
        [3591,"-","–"], [3798,"'","‘"], [3914,"'","’"], [3947,"'","’"], [3959,"-","–"], [3965,"'","’"],
        [3972,"'","’"], [4014,"'","’"], [4059,"'","’"], [4131,"'","’"], [4135,"."," "], [4508,"'","‘"],
        [4520,"'","’"], [4909,"'","’"], [4941,"."," "], [5039,"'","‘"], [5053,"'","’"], [5106,"'","’"],
        [5177,"'","’"], [5258,"'","’"], [5470,"'","’"]
      ]
    },
    {
      // Cambridge IELTS 17, pp. 81–82
      insertions:[{"before":"(echolocation ","after":"used by bats to target","text":"sequences "}],
      prefix:"*How Madagascar's bats are helping to save the rainforest*\n\nThere are few places in the ",
      length:5514,
      changes:[
        [15,"'","’"], [176,"'","’"], [334,"'","’"], [688,"'","’"], [867,"'","’"], [932,"'","’"],
        [1029,"'","’"], [1098,"'","’"], [1190,"\n"," "], [1191,"\n"," "], [1697,"'","’"], [1761,"'","’"],
        [1837,"'","’"], [1860,"'","‘"], [1965,"'","’"], [1979,"'","‘"], [2152,"'","’"], [2227,"'","’"],
        [2558,"'","‘"], [2573,"'","’"], [2913,"-","–"], [3037,"-","–"], [3713,"'","‘"], [3809,"'","’"],
        [3869,"'","‘"], [3904,"\n"," "], [3905,"\n"," "], [4003,"'","’"], [4240,"-","–"], [4305,"-","–"],
        [5078,"'","‘"], [5196,"'","’"], [5407,"'","‘"], [5409,"'","’"], [5428,"'","’"], [5442,"'","‘"],
        [5513,"'","’"]
      ]
    },
    {
      // Cambridge IELTS 17, pp. 89–90
      insertions:[{before:"visual images ",after:"such as chess boards",text:"– "}],
      prefix:"A. Next month, a chess player named Timur Gareyev will take on nearly 50 opponents at on",
      length:5065,
      changes:[
        [1,"."," "], [732,"."," "], [745,"'","’"], [1029,"'","‘"], [1137,"'","’"],
        [1191,"'","‘"], [1210,"'","’"], [1351,"'","’"], [1355,"."," "], [1580,"'","’"],
        [1798,"."," "], [2118,"."," "], [2405,"'","‘"], [2435,"'","’"], [2451,"'","‘"],
        [2496,"'","’"], [2505,"'","’"], [2729,"'","’"], [3074,"'","’"], [3089,"."," "],
        [3382,"'","‘"], [3437,"'","’"], [3453,"'","‘"], [3461,"'","’"], [3543,"'","’"],
        [3692,"'","’"], [3845,"'","’"], [4018,"'","‘"], [4177,"'","’"], [4195,"."," "],
        [4253,"'","’"], [4298,"'","’"], [4474,"-","–"], [4643,"'","’"], [4671,"."," "],
        [4815,"'","‘"], [4821,"'","’"], [4867,";",","], [4873,"'","’"], [4903,"'","’"],
        [4914,"'","‘"], [5064,"'","’"]
      ]
    }
  ];
  const cache=new Map();
  const edge=(text,tail)=>{
    const chars=Array.from(text.trim());
    return (tail?chars.slice(-30):chars.slice(0,30)).join('');
  };
  function format(text){
    if(typeof text!=='string'||!text.includes('\n'))return text;
    if(cache.has(text))return cache.get(text);
    const parts=text.split(/(\r?\n[ \t]*\r?\n(?:[ \t]*\r?\n)*)/);
    for(let i=1;i<parts.length-1;i+=2){
      const key=edge(parts[i-1],true)+'\u0000'+edge(parts[i+1],false);
      // Retain UTF-16 positions for selections, flashcards and saved annotations.
      if(continuations.has(key))parts[i]=' '.repeat(parts[i].length);
    }
    for(let i=0;i<parts.length;i+=2){
      const lines=parts[i].split(/(\r?\n)/);
      for(let j=1;j<lines.length-1;j+=2){
        const key=edge(lines[j-1],true)+'\u0000'+edge(lines[j+1],false);
        if(wrappedLines.has(key))lines[j]=' '.repeat(lines[j].length);
      }
      parts[i]=lines.join('');
    }
    let display=parts.join('');
    const edition=editions.find(row=>row.length===text.length&&text.startsWith(row.prefix));
    if(edition&&edition.changes.every(([at,before])=>text[at]===before)){
      const chars=display.split('');
      for(const [at,,after] of edition.changes)chars[at]=after;
      display=chars.join('');
    }
    if(cache.size>=32)cache.delete(cache.keys().next().value);
    cache.set(text,display);
    return display;
  }
  function project(source,escape){
    const text=format(source);
    const edition=editions.find(row=>row.insertions&&row.length===source.length&&source.startsWith(row.prefix)&&
      row.changes.every(([at,before])=>source[at]===before));
    const additions=(edition?.insertions||[]).flatMap(({before,after,text:added})=>{
      const context=before+after,index=source.indexOf(context);
      if(index<0||index!==source.lastIndexOf(context))return [];
      return [{at:index+before.length,added}];
    }).sort((a,b)=>a.at-b.at);
    function slice(start,end,html){
      let result='',cursor=start;
      const encode=html?escape:value=>value;
      for(const {at,added} of additions){
        if(at<=start||at>end)continue;
        result+=encode(text.slice(cursor,at));
        result+=html?'<span data-passage-insertion>'+escape(added)+'</span>':added;
        cursor=at;
      }
      return result+encode(text.slice(cursor,end));
    }
    return {text,render:(start,end)=>slice(start,end,true),plain:(start,end)=>slice(start,end,false)};
  }
  function sourceSelectionText(range){
    const selector='[data-passage-insertion]';
    const common=range.commonAncestorContainer;
    if((common.nodeType===1?common:common.parentElement)?.closest(selector))return '';
    const fragment=range.cloneContents();
    for(const addition of fragment.querySelectorAll(selector))addition.remove();
    return fragment.textContent;
  }
  return Object.freeze({format,project,sourceSelectionText});
});
