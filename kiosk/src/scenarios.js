const bricks = {
    yellow: { color: '#f2cd37', ink: '#1d1d1b' },
    blue: { color: '#0055bf', ink: '#ffffff' },
    red: { color: '#c91a09', ink: '#ffffff' },
    green: { color: '#237841', ink: '#ffffff' },
    orange: { color: '#fe8a18', ink: '#1d1d1b' },
    lime: { color: '#a5ca18', ink: '#1d1d1b' }
};

const drive = { move: { up: 'Go', side: 'Steer', down: 'Slow down' } };

const build = { pointer: { kind: 'drag', action: 'Build with the pieces' }, ...drive };

const walk = { move: { up: 'Walk', side: 'Turn' }, pointer: { kind: 'tap', action: 'Hop on a vehicle' } };

const medals = {
    1: { color: bricks.red.color, label: '1st place', headline: 'You won!', message: 'First across the line. What a driver!' },
    2: { color: bricks.blue.color, label: '2nd place', headline: 'So close!', message: 'Second place in a great race.' },
    3: { color: bricks.yellow.color, label: '3rd place', headline: 'You made it!', message: 'Third place, and a lap to be proud of.' }
};

function raceResult(result) {
    const medal = medals[result.place];
    if (!medal) {
        return null;
    }
    return { headline: medal.headline, message: medal.message, badge: { color: medal.color, label: medal.label } };
}

const ratings = {
    red: { color: bricks.red.color, label: 'Red brick', headline: 'Top score!' },
    blue: { color: bricks.blue.color, label: 'Blue brick', headline: 'Great job!' },
    yellow: { color: bricks.yellow.color, label: 'Yellow brick', headline: 'Mission complete!' }
};

function missionResult(message) {
    return (result) => {
        const rating = ratings[result.rating];
        if (!rating) {
            return null;
        }
        return { headline: rating.headline, message, badge: { color: rating.color, label: rating.label } };
    };
}

export const scenarios = [
    {
        id: 'jetski-build-race',
        title: 'Build a jet ski, then race it',
        blurb: 'Snap your own jet ski together, then race it on the water.',
        art: 'build',
        crop: '50% 59%',
        brick: bricks.yellow,
        duration: 'About 4 minutes',
        intro: 'Drag each piece from the shelf onto the model and it clicks into place. Then you’re off to the starting line for one lap against two other racers.',
        controls: build,
        touchHintPhases: ['race'],
        phases: {
            build: 'Build your jet ski',
            buildAssist: 'Let’s finish it together',
            toRace: 'Off to the race!',
            race: 'Follow the buoys',
            raceResult: 'Finish!'
        },
        scenes: { toRace: 'race' },
        finale: ['raceResult'],
        result: raceResult
    },
    {
        id: 'jetski-race',
        title: 'Jet ski race',
        blurb: 'One lap, two rivals, one finish line.',
        art: 'race',
        crop: '50% 68%',
        brick: bricks.blue,
        duration: 'About 2 minutes',
        intro: 'Your jet ski is waiting at the start. Follow the buoys and try to beat the other two racers to the finish line.',
        controls: drive,
        touchHintPhases: ['race'],
        phases: {
            race: 'Follow the buoys',
            raceResult: 'Finish!'
        },
        finale: ['raceResult'],
        result: raceResult
    },
    {
        id: 'pizza-brickster',
        title: 'Pizza for the Brickster',
        blurb: 'Papa Brickolini just got a pizza order from the jail.',
        art: 'pizza',
        brick: bricks.red,
        duration: 'About 3 minutes',
        intro: 'You’re Pepper Roni, and you deliver Papa Brickolini’s pizzas on your skateboard. Ride this one over to the jail. What could possibly go wrong?',
        controls: drive,
        touchHintPhases: ['delivery'],
        phases: {
            pizzeria: 'Listen to Mama and Papa',
            delivery: 'Take the pizza to the jail',
            brickster: 'Uh oh…'
        },
        finale: ['brickster'],
        result: (result) =>
            result.delivered
                ? {
                      headline: 'Pizza delivered!',
                      message: 'But the Brickster used its fumes to open the lock and escape! Catching him is a whole other adventure.'
                  }
                : null
    },
    {
        id: 'ambulance',
        title: 'Ambulance rescue',
        blurb: 'Two people need a lift to the hospital. Sirens on!',
        art: 'ambulance',
        crop: '34% 50%',
        brick: bricks.green,
        duration: 'About 6 minutes',
        intro: 'Someone needs a lift at the police station, and someone else at the pizzeria. Pick them both up, then race back to the hospital. The quicker you are, the better your score.',
        controls: drive,
        touchHintPhases: ['patients'],
        phases: {
            doctor: 'Listen to the paramedics',
            patients: 'Pick up both patients',
            pickup: 'The paramedics are on it',
            lastPatient: 'One more patient to go',
            toHospital: 'Back to the hospital!',
            ambulanceDone: 'Well done!'
        },
        finale: ['ambulanceDone'],
        result: missionResult('Everyone made it safely to the hospital. The island is lucky to have you.')
    },
    {
        id: 'tow-truck',
        title: 'Tow truck rescue',
        blurb: 'A race car is stuck on the racetrack and needs a tow.',
        art: 'towtrack',
        brick: bricks.orange,
        duration: 'About 3 minutes',
        intro: 'Drive to the racetrack, where the mechanics hook up a stuck race car. Then tow it back to the garage as fast as you can.',
        controls: drive,
        touchHintPhases: ['findCar'],
        phases: {
            findCar: 'Drive to the racetrack',
            towBack: 'Tow it back to the garage',
            towDone: 'Well done!'
        },
        finale: ['towDone'],
        result: missionResult('The race car is safely back at the garage. Nice towing!')
    },
    {
        id: 'free-roam',
        title: 'Explore the island',
        blurb: 'No missions. Three minutes to go wherever you like.',
        art: 'explore',
        brick: bricks.lime,
        duration: '3 minutes',
        intro: 'You’re Pepper Roni, outside the pizzeria. After a quick hello from the Infomaniac, wander around, look inside the buildings, or hop on a vehicle and go for a ride.',
        controls: walk,
        touchHintPhases: ['explore'],
        phases: {
            welcome: 'Listen to the Infomaniac',
            explore: 'Explore the island'
        },
        finale: [],
        timeUp: { headline: 'What a trip!', message: 'That’s your three minutes. Thanks for exploring LEGO Island.' }
    }
];

export function findScenario(id) {
    return scenarios.find((scenario) => scenario.id === id) || null;
}

export function nextScenario(scenario) {
    return scenarios[(scenarios.findIndex(({ id }) => id === scenario.id) + 1) % scenarios.length];
}

export function outro(scenario, end) {
    if (end.reason === 'completed') {
        return scenario.result?.(end.result || {}) || { headline: 'Well done!', message: 'Thanks for playing LEGO Island.' };
    }

    if (end.reason === 'timeout') {
        return scenario.timeUp || { headline: 'Time’s up!', message: 'Thanks for playing LEGO Island.' };
    }

    if (end.reason === 'idle') {
        return { headline: 'See you next time!', message: 'Thanks for visiting LEGO Island.' };
    }

    return { headline: 'Thanks for playing!', message: 'Come back and visit LEGO Island any time.' };
}
