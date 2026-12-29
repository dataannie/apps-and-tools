/* The words that codes are made from */
const list = text => text.trim().split(/\s+/);

export const PICKLEBALL = list(`
	dink paddle kitchen volley lob rally serve smash drive drop spin topspin backspin sidespin slice forehand backhand baseline sideline court net ball
	pickle pickler banger poach stack reset ace match game point score doubles singles partner receiver server return overhead flick roll block counter
	erne bert timeout sideout tiebreak league round champion warmup footwork grip crosscourt approach midcourt putaway dropshot shuffle switch rematch
	passing angle tweener lefty
`);

/* From the BIP-39 English word list (MIT licence), without words that are unpleasant or spelt differently in Australia */
export const EVERYDAY = list(`
	ability able about above absent absorb abstract absurd access account achieve acid acoustic acquire across act action actor actress actual adapt add
	address adjust admit advance advice aerobic affair afford again age agent agree ahead aim air airport aisle alarm album alert alien all alley allow
	almost alone alpha already also alter always amateur amazing among amount amused analyst anchor ancient angle animal ankle announce annual another
	answer antenna antique any apart apology appear apple approve april arch arctic area arena argue around arrange arrive arrow art artefact artist
	artwork ask aspect asset assist assume asthma athlete atom attend attitude attract auction audit august aunt author auto autumn average avocado avoid
	awake aware away awesome awkward axis baby bacon badge bag balance balcony ball bamboo banana banner bar barely bargain barrel base basic basket beach
	bean beauty because become before begin behave behind believe below belt bench benefit best better between beyond bicycle bike bind biology bird birth
	black blanket bless blossom blouse blue blur blush board boat boil bonus book boost border boring borrow boss bottom bounce box boy bracket brain
	brand brass bread breeze brick bridge brief bright bring brisk broccoli bronze broom brother brown brush bubble buddy budget build bulb bulk bundle
	burger bus business busy butter buyer buzz cabbage cabin cable cactus cake call calm camera camp can canal candy canoe canvas canyon capable capital
	captain car carbon card cargo carpet carry cart case cash castle casual cat catalog catch category cattle cause caution cave ceiling celery census
	century cereal certain chair chalk champion change chaos chapter charge chase chat cheap check cheese chef cherry chicken chief child chimney choice
	choose chuckle chunk churn cinnamon circle citizen city civil claim clap clarify clay clean clerk clever click client cliff climb clip clock clog
	close cloth cloud club clump cluster clutch coach coast coconut code coffee coil coin collect column combine come comfort comic common company concert
	conduct confirm congress connect consider control convince cook cool copper copy coral core corn correct cost cotton couch country couple course
	cousin cover crack cradle craft crane crater cream credit crew cricket crisp critic crop crowd crucial crunch crystal cube culture cup cupboard
	curious current curtain curve cushion custom cute cycle damp dance daring dash daughter dawn day deal decade december decide decorate deer define
	degree delay deliver demand denial depend depth derive describe design desk detail detect develop device devote diagram dial diamond diary dice diet
	differ digital dinner dinosaur direct discover dish display distance divide document dog dolphin domain donate door double dove draft dragon draw
	dream dress drift drill drive drop drum dry duck dune during dutch duty dynamic eager eagle early earn earth easily east easy echo ecology economy
	edge edit educate effort egg eight either elbow elder elegant element elephant elevator elite else embark embody embrace emerge emotion employ empower
	enable enact end endless endorse energy engage engine enhance enjoy enlist enough enrich enroll ensure enter entry envelope episode equal equip era
	essay essence eternal ethics evoke evolve exact example exchange excite exercise exhibit exist exotic expand expect explain express extend extra eye
	eyebrow fabric face faculty faith fame fancy fantasy farm fashion feature february feed feel fence festival few fiber fiction field figure file film
	final find fine finger finish firm first fish fit fitness fix flag flame flash flat flight flip float flock floor flower fluid flush fly foam focus
	fog fold follow food foot forest fork fortune forum forward foster found fox frame frequent fresh friend fringe frog front frost fruit fuel fun funny
	furnace future gadget gain galaxy gallery game gap garage garden garment gas gather gaze general genius genre gentle genuine gesture giant gift giggle
	ginger giraffe girl give glad glance glare glass glide glimpse globe glory glove glow glue goat gold good goose grace grain grant grape grass gravity
	great green grid grocery group grow guard guess guide guitar gym habit hair half hamster hand happy hard harvest hat have head health heart heavy
	hedgehog height hello helmet help hen hero hidden high hill hint history hobby hockey hold hole holiday home honey hood hope horn horse host hotel
	hour hover hub huge human humble hundred hurdle hurry ice icon identify image immense immune impact improve inch include income increase index
	indicate indoor industry infant inform inherit initial inner innocent input inquiry inside inspire install intact into invite involve iron island
	isolate issue item ivory jacket jaguar jar jazz jeans jelly jewel job join joke journey joy juice jump jungle junior just kangaroo keen keep ketchup
	key kick kid kind kingdom kit kitchen kite kitten kiwi knee knock know lab label ladder lady lake lamp language laptop large later latin laugh laundry
	lawn layer leader leaf learn leave lecture left legend leisure lemon lend length lens lesson letter level liberty library license life lift light like
	limit link lion liquid list little live load local lock logic long loop lottery loud lounge love loyal lucky luggage lunar lunch luxury lyrics machine
	magic magnet mail main major make mammal man manage mandate mango mansion manual maple marble march margin marine market marriage mask mass master
	match material math matrix matter maximum maze meadow mean measure meat mechanic medal media melody melt member memory mention menu merge merit merry
	mesh message method middle midnight milk million mimic mind minimum minute miracle mirror mix mixed mixture mobile model modify moment monitor monkey
	month moon more morning mosquito motion motor mountain mouse move movie much muffin mule multiply museum mushroom music must mutual myself mystery
	name napkin narrow nature near need nephew nest net network neutral news next nice night noble noise noodle normal north nose notable note notice
	novel now number oak observe obtain obvious occur ocean october off offer office often oil okay old olive olympic omit once one onion online only open
	opera opinion option orange orbit orchard ordinary orient original ostrich other outdoor outer output outside oval oven over own owner oxygen oyster
	paddle page pair palace palm panda panel panther paper parade parent park parrot party pass patch path patient patrol pattern pause pave payment peace
	peanut pear peasant pelican pen pencil people pepper perfect permit person pet phone photo phrase physical piano picnic picture piece pigeon pilot
	pink pioneer pipe pitch pizza place planet plastic plate play please pledge pluck plug plunge poem poet point polar pole pond pony pool popular
	portion position possible post potato pottery powder practice praise predict prefer prepare present pretty prevent price pride primary print priority
	private prize process produce profit program project promote proof proud provide public pudding pull pulp pumpkin puppy purchase purpose purse push
	put puzzle pyramid quality quantum quarter question quick quiz quote rabbit raccoon rack radar radio rail rain raise rally ramp ranch random range
	rapid rare rate rather raven raw razor ready real reason rebuild recall receive recipe record recycle reduce reflect reform region regular relax
	release relief rely remain remember remind render renew rent reopen repeat replace report require rescue resemble resist resource response result
	retire return reunion reveal review reward rhythm ribbon rice rich ride ridge right rigid ring rival river road roast robot robust rocket romance roof
	rookie room rose rotate rough round route royal rubber rug rule run runway rural saddle safe sail salad salmon salon salt salute same sample sand
	satisfy sauce save say scale scan scatter scene scheme school science scissors scout scrap screen script scrub sea search season seat second secret
	section security seed seek segment select sell seminar senior sense series service session settle setup seven shadow shaft shallow share shed shell
	shield shift shine ship shiver shoe shop short shoulder shrimp shrug shuffle shy side sight sign silent silk silly silver similar simple since sing
	siren situate six size skate sketch ski skill skirt sleep slice slide slight slot slow small smart smile smooth snack snap snow soap soccer social
	sock soda soft solar solid solution solve someone song soon sort soul sound soup source south space spare spatial speak special speed spell spend
	sphere spice spin split spoil sponsor spoon sport spot spray spread spring square squirrel stable stadium staff stage stairs stamp stand start state
	stay steak steel stem step stereo stick still stock stone stool story stove strategy street strong student stuff style subject subway success such
	sugar suggest suit summer sun sunny sunset super supply supreme sure surface surprise surround survey sustain swallow swap sweet swift swim swing
	switch syrup system table tackle tag tail talent talk tank tape target task taste taxi teach team tell ten tennis tent term test text thank that theme
	then theory there they thing this thought three thrive throw thumb ticket tide tiger tilt timber time tiny tip tired tissue title toast today toddler
	toe together token tomato tomorrow tone tonight tool tooth top topic toss total tourist toward tower town toy track trade traffic train transfer
	travel tray treat tree trend trial tribe trick trim trip trophy truck true truly trumpet trust truth try tube tuition tuna tunnel turn turtle twelve
	twenty twice twin twist two type typical umbrella uncover under undo unfold uniform unique unit universe unlock until unusual unveil update upgrade
	uphold upon upper urban usage use used useful usual utility vacuum vague valid valley valve van vanish various vast vault vehicle velvet vendor
	venture venue verb verify version very vessel viable vibrant video view village vintage virtual visa visit visual vital vivid vocal voice volcano
	volume wage wagon wait walk wall walnut want warm wash water wave way wealth wear weather web wedding weekend welcome west what wheat wheel when where
	whisper wide width wild will win window wine wing wink winner winter wire wisdom wise wish wolf wonder wood wool word work world worth wrap wrestle
	wrist write yard year yellow you zebra zone zoo
`);
