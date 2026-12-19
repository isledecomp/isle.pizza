import buildImage from './images/build.webp';
import raceImage from './images/race.webp';
import pizzaImage from './images/pizza.webp';

const steerControls = [
    { keys: ['↑'], action: 'Go' },
    { keys: ['←', '→'], action: 'Steer' },
    { keys: ['↓'], action: 'Slow down' }
];

export const scenarios = [
    {
        id: 'jetski-build-race',
        title: 'Build a jet ski, then race it',
        image: buildImage,
        duration: 'About 3 minutes',
        blurb: 'Put a jet ski together piece by piece, then take it out on the water against two rivals.',
        intro: [
            'First, build your jet ski. Grab a piece from the shelf and drag it onto the model. It clicks into place when it’s close.',
            'Once it’s finished, you’re off to the starting line for a lap around the bay.'
        ],
        controls: [
            { keys: ['Drag'], action: 'Build with the pieces' },
            ...steerControls
        ]
    },
    {
        id: 'jetski-race',
        title: 'Jet ski race',
        image: raceImage,
        duration: 'About 2 minutes',
        blurb: 'Your jet ski is fuelled up and waiting. One lap around the bay, two rivals, one finish line.',
        intro: [
            'Follow the buoys around the bay and try to beat the other two racers to the finish line.'
        ],
        controls: steerControls
    },
    {
        id: 'pizza-brickster',
        title: 'Pizza for the Brickster',
        image: pizzaImage,
        duration: 'About 3 minutes',
        blurb: 'Papa Brickolini has a pizza for the prisoner in the jail, and Pepper is the fastest skater on the island.',
        intro: [
            'You’re Pepper Roni! Papa Brickolini has a fresh pizza for the prisoner in the jail. Hop on your skateboard and ride it over to the police station.',
            'The faster you get there, the better. What could possibly go wrong?'
        ],
        controls: steerControls
    }
];

export function findScenario(id) {
    return scenarios.find((scenario) => scenario.id === id) || null;
}

const phaseLabels = {
    build: 'Build your jet ski',
    buildAssist: 'Let’s finish it together',
    toRace: 'Off to the race!',
    race: 'Race!',
    raceResult: 'Finish!',
    pizzeria: 'Pick up the pizza',
    delivery: 'Take the pizza to the jail',
    brickster: 'Uh oh…'
};

export const finalePhases = new Set(['raceResult', 'brickster']);

export function phaseLabel(phase) {
    return phaseLabels[phase] || '';
}

const places = {
    1: { headline: '1st place!', message: 'You won the race. What a driver!' },
    2: { headline: '2nd place!', message: 'So close! A great race.' },
    3: { headline: '3rd place!', message: 'You made it to the finish line. Nice racing!' }
};

export function outro(end) {
    const result = end.result || {};

    if (end.reason === 'completed') {
        if (result.place && places[result.place]) {
            return places[result.place];
        }
        if (result.delivered) {
            return {
                headline: 'Pizza delivered!',
                message: 'But the Brickster used the chance to escape from jail! Catching him is a whole other adventure.'
            };
        }
        return { headline: 'Well done!', message: 'Thanks for playing LEGO Island.' };
    }

    if (end.reason === 'timeout') {
        return { headline: 'Time’s up!', message: 'Thanks for playing LEGO Island.' };
    }

    if (end.reason === 'idle') {
        return { headline: 'See you next time!', message: 'Thanks for visiting LEGO Island.' };
    }

    return { headline: 'Thanks for playing!', message: 'Come back and visit LEGO Island any time.' };
}
