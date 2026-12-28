# בשעה טובה

A small web app that counts volunteering hours toward a goal, in academic hours of 45 minutes. Every report is a glass of water with a fish in it, poured into an aquarium that fills up as the goal gets closer.

**https://tomer1917.github.io/shaa-tova/**

- Report in academic hours, in regular hours, or from a start time to an end time on a 24-hour clock. The app converts and asks how to round.
- Count several volunteerings side by side, each with its own name, goal, aquarium and history. A drop bar beside the title switches between them.
- Every report can be viewed, edited and deleted, with an optional date, place, subject and notes.
- Export each volunteering to PDF and Excel, ready to hand in.
- Works on iPhone and Android, in the browser or from the home screen, also without a connection.
- Nothing is collected. The hours stay in the browser of the phone they were typed on. There is no account and no server.

The interface is in Hebrew.

## Changing it

The app is plain HTML, CSS and JavaScript in `app/`. There is nothing to install or build.

```
python -m http.server 8000 --directory app
node --test "tests/*.test.mjs"
```

A push to `main` runs the tests and publishes the app. Phones that already have it offer the new version the next time it is opened.

## Credits

The typeface is [Heebo](https://fonts.google.com/specimen/Heebo), under the SIL Open Font License (`app/fonts/OFL.txt`). The fish, icons and animations are drawn in code.
