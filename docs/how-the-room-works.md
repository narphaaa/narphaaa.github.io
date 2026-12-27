# How the room works

The top of the page is a small version of [my RTI simulator](https://github.com/narphaaa/rti-simulator). RTI stands for radio tomographic imaging: working out what's in a room from how it gets in the way of radio signals. A CT scan does the same with X-rays.

## The idea

Put radios around the walls and have each one listen to the others. When something stands between two of them, that signal gets weaker. One weak link only says "there's something along this line". With enough lines crossing at different angles, only one arrangement of stuff explains them all.

The page has 72 radios. Pairs on the same wall are skipped, since they'd only see along the wall, which leaves 1,744 links.

## The maths

The room is a grid of 128 × 36 cells. Each cell has a number from 0 (empty) to 1 (solid). Then

```
y = W x
```

- `x` is the 4,608 cells, which is what we want to know
- `y` is how much each of the 1,744 links was weakened, which is what the radios measure
- `W` says how far link *i* travels through cell *k*, found with Siddon's algorithm by cutting each line wherever it crosses the grid

There are more unknowns than measurements, so you can't just invert `W`. The page starts with an empty room and keeps correcting it:

1. Work out what the links would measure if the current guess were right.
2. Compare that with the real measurements.
3. Spread each link's error back over the cells it passes through.
4. Keep every cell between 0 and 1.

This is called SIRT. Each round also carries on a little in the direction it was already moving, which gets there much faster. Step 4 matters more than it looks: knowing that nothing can be emptier than empty makes up for a lot of missing measurements.

A round takes about a third of a millisecond on a desktop PC. The page runs around 360 a second while something is changing and stops when it's done. It starts slowly when the page opens so you can watch.

The 3D simulator uses Tikhonov regularisation instead, which solves the whole thing in one go. That's fine for one picture, but this has to keep up with your cursor.

## The picture

How solid a cell is becomes its height, and it's all drawn as squares on a 2D canvas. The leftover specks between the letters are real mistakes in the reconstruction. Values are pushed towards flat or full height so the roofs come out clean, but nothing is added that the solver didn't find.

When you move through the name, the *actual* contents of the room are bent around you, the links are measured again, and the solver has to catch up. When you change the number of radios it starts again from nothing, because the old picture would be cheating.

## What's not real

- There are no actual radios. The page simulates the measurements, then solves them without looking at the original.
- The same simple model makes the measurements and solves them, and there's no noise. That makes it much easier than real life.
- Real signals bounce off walls and bend around things. They don't travel in thin straight lines, so a real version would be far blurrier.

## Drawings as text

A drawing is stored as the lengths of its empty and solid stretches, or one bit per cell if that's shorter, and written in base64url. The longest possible one is 769 characters, so it fits in a link. The decoder only accepts exactly what the encoder would have written.

## Trying it from the console

```js
room.solved   // what the radios think is in the room, row by row
room.actual   // what's really there
room.links    // how many links there are
```
