/* The text of the sample book in English, for every language but Turkish. Same structure as text.tr.js. */
'use strict';
module.exports = ({ fig, ask, card, table, svg }) => ({
  lang: 'en', title: 'Black Holes: The Depths of the Universe and Efai Intelligence', short: 'Black Holes', creator: 'Pagae · Efai Intelligence',
  cover: ['BLACK', 'HOLES', 'The depths of the universe and Efai Intelligence', 'PAGAE SAMPLE BOOK'], contents: 'Contents', chapter: 'CHAPTER', cardName: 'Fact card', askName: 'Ask Efai',
  labels: {
    anatomy: ['Event horizon', '1 rₛ', 'Photon sphere', '1.5 rₛ', 'Innermost stable orbit', '3 rₛ', 'Accretion disk', 'Edge of the shadow 2.6 rₛ'],
    rays: ['Light passing far away: bent slightly', 'Light passing close: turned back', 'Light passing too close: swallowed'],
    size: ['Orbit of Mercury', 'Orbit of Neptune', 'M87* event horizon', 'Sgr A* event horizon', 'Compared with the orbit of Neptune', 'Compared with the orbit of Mercury'],
    time: ['Distance from the centre (rₛ)', 'Rate of the clock', 'A far clock = 1'], wave: ['Inspiral', 'Merger', 'Ringdown', 'Time'],
    efai: ['You', 'Your question and the page', 'Pagae', 'Only the passage needed', 'Efai', 'The answer with page numbers'], star: ['Hydrogen', 'Helium', 'Carbon', 'Neon', 'Oxygen', 'Silicon', 'Iron core'],
  },
  front: `<h1>How to read this book</h1>
<p>This is a small encyclopedia that comes with Pagae. It tells how black holes are born, how they bend light and time, how we came to see them, and what we do not know yet. It can be read without the internet; all of its text and pictures are on your phone.</p>
<p>Some pictures <b>move</b>. Tap one to stop it and tap again to play it. They stop by themselves while you turn a page and when the app is in the background.</p>
<p>The framed questions are <b>Efai points</b>. Tap one and the question is written into the Efai window; sending it is up to you. You can try it with this one.</p>
${ask('What does this book cover? Give a short summary and tell me where to start.', 'What is in this book, and where should I start?')}
<p>Numbers in square brackets point to the list of sources at the end. Measured values are given with their uncertainty, and estimates are called estimates.</p>`,
  chapters: [
    { title: 'Where light cannot escape', lead: 'From a thought experiment to an object with a portrait', body: `
<h2>What is a black hole?</h2>
<p>A black hole is a region of space in which mass is packed so tightly that nothing crossing its boundary can come back, not even light. The boundary is called the <b>event horizon</b>. It is not a solid surface and there is nothing to stand on. It is a border in spacetime that can be crossed in one direction only.</p>
<p>Contrary to a common belief, black holes do not suck in their surroundings like a vacuum cleaner. If the Sun were replaced today by a black hole of the same mass, the Earth would stay on the same orbit; it would only become very cold and dark. Gravity becomes extraordinary only close to the hole.</p>
<h2>An idea two centuries old</h2>
<p>In 1783 the English clergyman and natural philosopher John Michell worked out that the light of a star large and dense enough could not escape its own gravity. Pierre-Simon Laplace wrote down a similar thought in 1796. As the nature of light became better understood, the idea was forgotten for a long time.</p>
<p>Einstein completed general relativity in 1915. A few weeks later Karl Schwarzschild, serving at the front, found the first exact solution of its equations [1]. It contained the radius that now carries his name. In 1939 Robert Oppenheimer and Hartland Snyder showed how a collapsing star cuts itself off from the outside world [2]. In 1965 Roger Penrose proved that, under certain conditions, such a collapse must end in a singularity [3].</p>
<h2>From theory to observation</h2>
<p>Cygnus X-1, in the constellation of the Swan, became the first widely accepted black hole; its mass is about 21 times that of the Sun [4]. Stars circling Sagittarius A* in the centre of the Milky Way were followed for decades, and the unseen object between them was weighed at 4.30 million solar masses [5]. Reinhard Genzel and Andrea Ghez shared the 2020 Nobel Prize in Physics for this work with Roger Penrose, who received it for his proof.</p>
<p>On 10 April 2019 the first image of a black hole’s shadow was published. Its story is in chapter five.</p>
${ask('What would happen to the Earth if the Sun were replaced by a black hole of the same mass? Explain step by step.', 'What if the Sun were a black hole?')}
${card(['<b>Definition:</b> a region of no return, where the escape speed reaches the speed of light', '<b>Its boundary:</b> the event horizon; geometry, not matter', '<b>First exact solution:</b> Karl Schwarzschild, published in 1916', '<b>First image:</b> M87*, 10 April 2019'])}` },
    { title: 'The last day of a star', lead: 'How are black holes born?', body: `
<h2>A fire in balance</h2>
<p>A star is a balance that lasts for millions of years. Gravity squeezes it inwards while the energy released by fusion in its core pushes outwards. When the hydrogen runs out, the core shrinks, heats up and starts to burn the next element: helium, carbon, neon, oxygen, silicon.</p>
${fig('star', 'A massive star cut open just before its collapse', 'A massive star just before its collapse. The order of the shells is right; their thickness is not to scale, and the real core is far smaller.', { svg: 'star' })}
<p>Every stage is faster than the one before. In a star of about 25 solar masses, hydrogen lasts for millions of years, carbon for a few centuries and silicon for about a day [6]. In the end iron piles up in the core. Fusing iron does not release energy, it costs energy. The fire goes out.</p>
<h2>Collapse</h2>
<p>Once the iron core exceeds about 1.4 solar masses, the <b>Chandrasekhar limit</b>, the pressure of its electrons can no longer hold it. It falls in within less than a second, at tens of thousands of kilometres per second.</p>
${fig('fall', 'A massive star collapses, explodes and leaves a black hole', 'Collapse, supernova and the black hole that stays behind. This is an illustration: the real collapse takes seconds, the spreading of the remnant centuries.', { move: 1 })}
<p>What follows depends on the mass. The core may survive as a <b>neutron star</b>. The largest mass a neutron star can carry is not known exactly; estimates lie between two and three solar masses. Beyond that limit no known force can stop the collapse, and a black hole is born. Some stars are thought to collapse quietly, without a bright explosion.</p>
<h2>Black holes in three sizes</h2>
${table(['Kind', 'Mass (Sun = 1)', 'Example'], [['Stellar', 'about 3 – 100', 'Gaia BH3: 33'], ['Intermediate', '100 – 100,000', 'A few candidates'], ['Supermassive', '100,000 – billions', 'Sgr A*: 4.3 million']])}
<p>Gaia BH3, about 2,000 light years away, is a quiet black hole that takes no matter from its companion. Only the slight wobble of that star on the sky gave it away [7].</p>
<p>How supermassive black holes grew so quickly is still an open question. Observations with the James Webb Space Telescope and Chandra point to large black holes when the universe was only about 470 million years old [8].</p>
${ask('Why does a star collapse once fusion stops at iron? Explain binding energy with a simple example.', 'Why does iron end a star?')}
${card(['<b>Chandrasekhar limit:</b> about 1.4 solar masses', '<b>Silicon burning:</b> about one day', '<b>Collapse of the core:</b> less than a second', '<b>Centre of our galaxy:</b> 4.30 million solar masses'])}` },
    { title: 'The event horizon', lead: 'The line of no return', body: `
<h2>One radius, one formula</h2>
<p>The radius of the horizon of a black hole that does not spin depends on its mass alone:</p>
<p class="f">r<sub>s</sub> = 2GM / c²</p>
<p>G is the gravitational constant, M the mass and c the speed of light. The result is strikingly simple: about 3 kilometres for every solar mass. Double the mass and the radius doubles too.</p>
${table(['Object', 'Mass (Sun = 1)', 'Schwarzschild radius'], [['Earth', '0.000003', '9 millimetres'], ['Sun', '1', '2.95 kilometres'], ['Gaia BH3', '33', '97 kilometres'], ['Sgr A*', '4.3 million', '12.7 million km'], ['M87*', '6.5 billion', '19 billion km']])}
<p>The Earth and the Sun will not become black holes; the table only shows how far they would have to be squeezed.</p>
<h2>Around the hole</h2>
${svg('anatomy', 'The regions around a black hole, to scale', 'The surroundings of a black hole that does not spin, to scale. rₛ is the Schwarzschild radius.')}
<p>At the <b>photon sphere</b> (1.5 r<sub>s</sub>) light can travel in a circle, but the orbit is unstable: the smallest nudge sends it in or out. The innermost orbit on which matter can circle stably lies at 3 r<sub>s</sub>. Further in, everything falls quickly.</p>
<h2>What does a distant observer see?</h2>
<p>Imagine watching, from a safe distance, a lamp that falls towards a black hole and blinks once a second. As it gets closer the blinks arrive further apart, and its light turns red and faint. You never see it cross the horizon; the image freezes just outside, darkens and is gone.</p>
${fig('infall', 'A light falling into a black hole as seen from far away', 'A falling light as seen from far away. The dots were left at equal intervals of the lamp’s own clock. Position and reddening were computed from general relativity.', { move: 1 })}
<p>Someone falling with the lamp notices nothing special at the horizon. They cross it in a finite time, and from then on the way to the centre cannot be avoided.</p>
<h2>Stretched thin</h2>
<p>If gravity pulls harder on your feet than on your head, your body is stretched. This is called <b>spaghettification</b>. At the horizon of a black hole of ten solar masses, the difference between the head and feet of a two-metre person is millions of times the gravity on Earth. At the horizon of Sagittarius A* it is about one ten-thousandth of it: you could cross the horizon of a large black hole without feeling anything.</p>
${ask('Why is the tidal force at the horizon of a large black hole weaker? Use the formula, but keep it simple.', 'Why are large black holes “gentler”?')}
${card(['<b>Schwarzschild radius:</b> 2GM / c², 2.95 km per solar mass', '<b>Photon sphere:</b> 1.5 rₛ', '<b>Innermost stable orbit:</b> 3 rₛ', '<b>Spinning black holes:</b> described by Roy Kerr’s solution of 1963; their horizons are smaller'])}` },
    { title: 'The accretion disk', lead: 'The brightest fire surrounds the dark', body: `
<h2>Why does falling matter shine?</h2>
<p>A black hole gives off no light, yet its surroundings can be among the brightest places in the universe. Gas that comes near nearly always has some rotation, so it does not fall straight in but forms a <b>disk</b>. The inner rings turn faster than the outer ones. Turbulence and friction, driven by magnetic fields, heat the gas to millions of degrees.</p>
${fig('disk', 'A black hole and its accretion disk', 'A live picture: the paths of light are computed in Schwarzschild geometry, the colours of the plasma are artistic. The far side of the disk appears above and below the hole because gravity bends its light.', { live: 'cx=0.5 cy=0.5 r=0.15 incl=9 roll=-9 dist=30 warm=1' })}
<h2>The most efficient engine</h2>
<p>Fusing hydrogen turns about 0.7 percent of the mass into energy. For matter falling through a disk into a black hole that does not spin the figure is 5.7 percent, and for the fastest spinning ones it reaches, in theory, about 42 percent.</p>
${table(['Process', 'Mass turned into energy'], [['Hydrogen fusion', '0.7 %'], ['Black hole without spin', '5.7 %'], ['Fastest spinning black hole', 'up to 42 %']])}
<p>This is why the centres of some galaxies outshine all of their stars together. We call them <b>quasars</b>.</p>
<h2>Why is one side brighter?</h2>
<p>In the inner disk the gas moves at a good part of the speed of light. Light from the side coming towards us is strengthened and shifted to the blue, light from the other side is weakened. This <b>relativistic beaming</b> is the reason for the uneven brightness in the picture above. The same asymmetry is seen in the real image of M87* [9].</p>
<h2>Jets</h2>
<p>Some black holes throw part of the matter they cannot catch out along their poles, in two thin beams at nearly the speed of light. The jet of the galaxy M87 is about 5,000 light years long. Its power is thought to come from the spin of the hole and the magnetic fields around it; the details are still being studied.</p>
${fig('disktop', 'The accretion disk seen from above', 'The same disk from 60 degrees above. The inner rings keep overtaking the outer ones.', { live: 'cx=0.5 cy=0.5 r=0.13 incl=60 roll=0 dist=30 warm=1' })}
${ask('Explain relativistic beaming (the Doppler effect) in an accretion disk with an everyday comparison.', 'Why is one side of the disk brighter?')}
${card(['<b>Quasar:</b> a supermassive black hole that is being fed quickly', '<b>Efficiency:</b> 8 to 60 times that of hydrogen fusion', '<b>Source of the heat:</b> orbital energy, turbulence and friction', '<b>Jet of M87:</b> about 5,000 light years'])}` },
    { title: 'Bending light', lead: 'Gravity works like a lens', body: `
<h2>Going straight in curved space</h2>
<p>In general relativity mass curves spacetime, and light follows the straightest path there is in that curved geometry. From far away the path looks bent. During the solar eclipse of 29 May 1919 Arthur Eddington and his colleagues reported that starlight passing the Sun was deflected as Einstein had predicted: by 1.75 arcseconds at its edge [10].</p>
${fig('funnel', 'The curvature of space around a black hole', 'Flamm’s paraboloid: the true curvature of space outside a black hole that does not spin. The orange ring is the event horizon. The depth is not a direction in space; it only shows the curvature.')}
<p>Close to a black hole the deflection is far larger.</p>
${svg('rays', 'Rays of light passing a black hole', 'Rays passing a black hole. Their paths were computed step by step in Schwarzschild geometry.')}
<h2>Einstein rings</h2>
<p>When a distant galaxy, a mass and we ourselves are lined up, the light of the galaxy reaches us around all sides of the mass and we see a ring. Astronomers use this <b>gravitational lensing</b> to study galaxies too far away to be seen otherwise.</p>
${fig('lens', 'A galaxy passing behind a black hole', 'A galaxy passes behind a black hole. The path of every ray was computed; an Einstein ring forms when they line up.', { move: 1 })}
<h2>A picture of a shadow</h2>
<p>The Event Horizon Telescope makes radio telescopes all over the world work as one. In April 2017 eight of them looked at the centre of the galaxy M87. After two years of analysis a bright ring appeared, 42 ± 3 microarcseconds across, with darkness inside. The mass derived from it is 6.5 ± 0.7 billion solar masses [9]. That angle is the size of an eight-centimetre orange on the Moon, seen from the Earth.</p>
<p>In May 2022 the same team showed Sagittarius A* in the centre of our own galaxy: a ring of 51.8 ± 2.3 microarcseconds [11]. The two black holes differ in mass more than a thousandfold, and yet their images look alike, just as general relativity expects.</p>
${svg('size', 'The horizons of M87* and Sgr A* compared with the Solar System', 'Two giants beside the Solar System. Each panel has its own scale.')}
${ask('How does the Event Horizon Telescope work? What does a telescope the size of the Earth mean?', 'How do you build a telescope the size of the Earth?')}
${card(['<b>1919:</b> the deflection of starlight is measured', '<b>Ring of M87*:</b> 42 ± 3 microarcseconds', '<b>Ring of Sgr A*:</b> 51.8 ± 2.3 microarcseconds', '<b>Width of the shadow:</b> about 5.2 rₛ, larger than the horizon itself'])}` },
    { title: 'Where time slows down', lead: 'The same clock, two different times', body: `
<h2>Mass slows clocks</h2>
<p>A clock in a strong gravitational field runs slow compared with one far away. It is not broken: time really passes more slowly there. For a clock hovering near a black hole the rate is</p>
<p class="f">rate = √(1 − r<sub>s</sub> / r)</p>
${fig('clocks', 'Two clocks, one near a black hole and one far away', 'The orange clock hovers at 1.125 rₛ, the blue one is far away. While the blue clock makes three turns, the orange one makes one.', { move: 1 })}
${table(['Distance', 'Rate', '1 hour there, far away…'], [['10 rₛ', '0.95', '1 hour 3 minutes'], ['3 rₛ', '0.82', '1 hour 13 minutes'], ['2 rₛ', '0.71', '1 hour 25 minutes'], ['1.125 rₛ', '0.33', '3 hours'], ['1.01 rₛ', '0.10', 'about 10 hours']])}
<p>These values are for a clock that hovers. A clock in orbit runs slower still, because of its speed.</p>
${svg('time', 'The rate of a clock at different distances', 'The rate of the clock falls to zero as the horizon comes near.')}
<h2>It happens in your phone, too</h2>
<p>The clocks in GPS satellites gain about 45 microseconds a day because the Earth’s gravity is weaker up there, and lose about 7 because of their speed. The net difference is about 38 microseconds a day [12]. Left uncorrected, the error in position would grow by kilometres every day.</p>
<p>The effect has also been measured in the laboratory. In 1960 Robert Pound and Glen Rebka showed that the frequency of light changes even over the 22.5 metres between the top and the bottom of a tower [13].</p>
<h2>Who is right?</h2>
<p>Both observers. The one nearby sees nothing odd about their own clock and sees the distant one run fast. The distant one sees the nearby clock run slow. When they meet again, the one who stayed close has really aged less.</p>
${ask('If an astronaut hovers at 2 rₛ for a year, how many years pass on Earth? Work it out with the formula and show the steps.', 'One year there, how many here?')}
${card(['<b>At 1.125 rₛ:</b> a clock runs at one third of the rate', '<b>GPS correction:</b> about 38 microseconds a day', '<b>First laboratory measurement:</b> Pound and Rebka, 1960', '<b>At the horizon:</b> seen from afar, the clock stops'])}` },
    { title: 'Tremors of spacetime', lead: 'Listening to black holes', body: `
<h2>A wave went by</h2>
<p>On 14 September 2015 the two LIGO detectors in the United States recorded a tremor that lasted a fifth of a second. About 1.3 billion light years away, two black holes of 36 and 29 solar masses had merged. One of 62 solar masses was left. The difference of about three solar masses had been radiated as <b>gravitational waves</b> [14].</p>
${fig('wave', 'Two black holes circling each other and the waves they send out', 'Two black holes circling each other. The waves spread as a spiral with two arms. Their heights are greatly exaggerated so that they can be seen.', { move: 1 })}
<p>When the wave reached the Earth it changed lengths by about one part in 10<sup>21</sup>. In LIGO’s four-kilometre arms that is one four-hundredth of the width of a proton.</p>
<h2>Inspiral, merger, ringdown</h2>
${svg('wave', 'The gravitational-wave signal of a merger', 'The shape of a merger signal: a simplified model, computed from the motion of two masses for the inspiral and from a fading vibration for the ringdown.')}
<p>The closer the black holes come, the faster they circle; the signal rises in both frequency and strength. After the merger the new black hole rings briefly like a struck bell. That ringing depends on its mass and spin alone.</p>
<h2>Hawking was right</h2>
<p>In 1971 Stephen Hawking argued that the total area of black hole horizons cannot shrink. <b>GW250114</b>, recorded on 14 January 2025, was the clearest signal up to then. Two black holes of 33.6 and 32.2 solar masses merged, and the final area was shown with high confidence to be larger than the two at the start [15].</p>
<p>The catalogue of LIGO, Virgo and KAGRA lists 218 candidate events observed up to January 2024 [16]. Since the first signal, mergers of black holes have turned from single news stories into a census.</p>
${ask('How can LIGO measure a change smaller than a proton? Explain the interferometer simply.', 'How does LIGO measure something so small?')}
${card(['<b>First signal:</b> GW150914, 14 September 2015', '<b>Mass turned into energy:</b> about 3 solar masses', '<b>Speed of the waves:</b> the speed of light', '<b>Candidates in the catalogue:</b> 218 (GWTC-4.0)'])}` },
    { title: 'What we do not know', lead: 'Singularities, Hawking radiation and lost information', body: `
<h2>Where the equations fall silent</h2>
<p>General relativity predicts a <b>singularity</b> at the centre of a black hole, where density and curvature become infinite. Most physicists see it not as a real object but as a sign that the theory has reached its own limit. Quantum effects must matter there, but we do not yet have a theory, confirmed by experiment, that unites gravity with quantum mechanics.</p>
<h2>Black holes are not quite black</h2>
<p>In 1974 Hawking showed that, once quantum effects are included, black holes should give off very faint thermal radiation [17]. The smaller the mass, the higher the temperature:</p>
<p class="f">T ≈ 6 × 10<sup>−8</sup> K × (mass of the Sun / M)</p>
<p>For a black hole of one solar mass that is tens of millions of times colder than the 2.7 kelvin background radiation that fills the universe. Such a hole absorbs far more today than it loses. Left alone in empty space, it would take about 10<sup>67</sup> years to evaporate. Hawking radiation has not been observed directly from any black hole.</p>
<h2>Where does the information go?</h2>
<p>In quantum mechanics information is never destroyed. If a black hole evaporates completely, what becomes of the information about everything that fell in? This <b>information paradox</b> has been debated for fifty years. Recent calculations suggest that the information comes out with the radiation; there is no agreement on how.</p>
<h2>Open questions</h2>
<ul><li>How did the first supermassive black holes grow so quickly?</li><li>Where are the intermediate black holes?</li><li>What is at the centre instead of a singularity?</li><li>What exactly drives the jets?</li><li>Are there tiny black holes left over from the Big Bang?</li></ul>
<p>It is good news that this list is not short. You can tell that a science is alive by its questions more than by its answers.</p>
${ask('Explain the black hole information paradox at high-school level. Which parts are proven and which are debated?', 'What is the information paradox, and what is certain?')}
${card(['<b>Observed:</b> the shadow, stellar orbits, waves from mergers', '<b>Calculated, not observed:</b> Hawking radiation', '<b>Unknown:</b> what takes the place of the singularity', '<b>Time to evaporate:</b> about 10<sup>67</sup> years for one solar mass'])}` },
    { title: 'Reading with Efai', lead: 'A way of reading that carries your questions along', body: `
<h2>What is Efai?</h2>
<p>Efai is the AI assistant inside Pagae. It does not read a book for you; it is there when you get stuck. It simplifies a paragraph, opens up a formula step by step, explains an idea with a comparison or makes questions from a chapter.</p>
<h2>What happens behind the scenes?</h2>
${svg('efai', 'The way of a question from Pagae to Efai', 'The way of a question. The whole book is never sent.')}
<p>When you ask something, Pagae finds the passage that belongs to your question on the phone and sends only that. You can go on reading while the answer is on its way. Answers show the number of the page they rest on; tap the number to go there.</p>
<h2>Efai can be wrong</h2>
<p>AI models can write sentences that are convincing and false. When something matters:</p>
<ul><li>Open the page it points to and read it yourself.</li><li>Check numbers and dates at the source. The sources of this book are on the pages that follow.</li><li>If in doubt, ask: “How do you know that?”</li></ul>
<h2>Good question, good answer</h2>
${table(['Instead of', 'Try'], [['What is a black hole?', 'Explain the event horizon to a 12-year-old'], ['What is this formula?', 'What happens in this formula if M doubles?'], ['Summarise', 'Sum this chapter up in three points and ask me one question']])}
${fig('o9wide', 'Efai’s black hole', 'The black hole of the Efai tab. The same computation in cold colours; the paths of light are real, the colours artistic.', { live: 'cx=0.5 cy=0.5 r=0.16 incl=9 roll=-9 dist=30 warm=0' })}
${ask('Make a short quiz of five questions from this book. Put the answers at the end.', 'Give me a quiz about this book')}
${card(['<b>Sent:</b> your question and the passage it needs, never the whole book', '<b>Permission:</b> asked for the first time you use it', '<b>Answers:</b> come with page numbers, so you can check them', '<b>This book:</b> can be read without the internet'])}` },
  ],
  quizName: 'Test yourself', quiz: [["Is the event horizon a surface?", "If the Sun became a black hole, would the Earth fall in?", "How was the black hole in the Milky Way’s centre weighed?"], ["Why does the core of a star stop at iron?", "What happens beyond the Chandrasekhar limit?", "How can a quiet black hole be found?"], ["If the mass doubles, how much larger is the horizon?", "What does a far observer see of the falling lamp, and what does someone falling with it see?", "Which horizon could you cross without feeling it?"], ["Why do the surroundings of a dark object shine?", "Why does the back of the disk appear above the hole?", "How many times more efficient than fusion can accretion be?"], ["When does an Einstein ring form?", "Why does the shadow look larger than the horizon?", "Why do the images of M87* and Sgr A* look alike?"], ["How many hours far away is one day at 2 rₛ?", "Why are GPS clocks corrected?", "Does the nearby person see anything odd about their own clock?"], ["Where did the missing three solar masses go?", "Why does the signal speed up at the end?", "Which prediction did GW250114 test?"], ["Why is a singularity taken as a warning sign?", "Which black hole is hotter: a large or a small one?", "Has Hawking radiation been observed?"], ["How much of a book does Pagae send to Efai?", "How can you check an answer from Efai?", "What does a good question say?"]],
  glossaryTitle: 'Glossary', glossary: [['Accretion disk', 'The disk of matter that spirals towards a black hole.'], ['Chandrasekhar limit', 'The largest mass that the pressure of electrons can carry in a white dwarf or a stellar core; about 1.4 solar masses.'], ['Event horizon', 'The boundary from beyond which no signal can reach the outside.'], ['Gravitational wave', 'A tremor of spacetime sent out by accelerating masses; it travels at the speed of light.'], ['Light year', 'The distance light travels in a year; about 9.46 trillion kilometres.'], ['Microarcsecond', 'One 3.6-billionth of a degree.'], ['Neutron star', 'A collapsed star the size of a city, made almost entirely of neutrons.'], ['Photon sphere', 'The unstable distance at which light can travel in a circle.'], ['Schwarzschild radius (rₛ)', 'The radius of the horizon of a black hole that does not spin.'], ['Singularity', 'The place where, in general relativity, curvature becomes infinite.']],
  sourcesTitle: 'Sources', notesTitle: 'About the pictures',
  notes: `<p>Every picture in this book was made for Pagae; no stock photographs were used. In the black hole views, the lensing animation and the drawing of the rays, the paths of light were computed in Schwarzschild geometry. The colours and brightness of the plasma are artistic. The collapse and the surface of waves are illustrations. The star cut open and Flamm’s paraboloid were made in Blender.</p><p>The text was reviewed in December 2026. Research on black holes moves quickly; new measurements may change the numbers given here.</p>`,
});
