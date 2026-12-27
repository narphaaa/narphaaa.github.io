# how the room works

it's a small 2D version of [my rti simulator](https://github.com/narphaaa/rti-simulator). rti is radio tomographic imaging, so working out what's in a room from how it blocks radio signals. like a CT scan but with radio instead of X-rays.

## the idea

put radios around the walls and have them all listen to each other. if something's between two of them, that signal gets weaker. one weak link only tells you something's on that line, but with enough lines crossing at different angles you can work out where everything is.

there's 72 radios. pairs on the same wall get skipped (they'd only see along the wall), which leaves 1,744 links.

## the maths

the room is a 128 × 36 grid, each cell goes from 0 (empty) to 1 (solid).

```
y = Wx
```

- `x`: the 4,608 cells, what we want
- `y`: how much each of the 1,744 links got weaker, what the radios measure
- `W`: how far link i goes through cell k, from Siddon's algorithm

there's more unknowns than measurements so you can't just invert `W`. it starts with an empty room and keeps correcting it:

1. work out what the links would measure if the current guess was right
2. compare with the real measurements
3. spread each link's error back over the cells it goes through
4. keep every cell between 0 and 1

this is SIRT, with some momentum so it gets there faster. step 4 does a lot, knowing nothing can be emptier than empty makes up for a lot of the missing measurements.

one round takes about 0.3ms on my pc. it does around 360 a second while something's changing, then stops. it starts slow on purpose so you can watch it.

the 3D one uses Tikhonov regularisation, which solves it in one go. fine for one picture, but this has to keep up with your cursor.

## the picture

how solid a cell is = how tall it gets. the specks between the letters are real mistakes in the reconstruction. heights get pushed towards flat or full so the tops look clean, but nothing's added that the solver didn't find.

when you walk through it, what's actually in the room bends around you, the links get measured again and the solver has to catch up. same when you type a name or point at a project: the new thing gets put in the room and the solver works it out from the old picture, so you see it fall apart and rebuild. changing the number of radios starts it from nothing, bc keeping the old picture would be cheating.

## what's not real

- there's no actual radios. the page simulates the measurements, then solves them without looking at the original
- the same simple model makes the measurements and solves them, with no noise, so it's way easier than real life
- real signals bounce off walls and bend around things, so a real one would be a lot blurrier

## drawings as text

a drawing is stored as the lengths of its empty and solid runs, or one bit per cell if that's shorter, then base64url. 769 characters max so it fits in a link. the decoder only takes exactly what the encoder would've written.

## poking at it

in the console:

```js
room.solved   // what the radios think is there, row by row
room.actual   // what's really there
room.links    // how many links
```
