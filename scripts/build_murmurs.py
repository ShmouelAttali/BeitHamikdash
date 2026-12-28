#!/usr/bin/env python3
"""
The murmur of the people in the courts (public/sounds/murmur/): short recordings, one voice each,
that src/world/murmur.ts plays from the mouth of one certain person. Two who stand together talk,
one says a line and the other answers; a man on his own says Tehillim quietly.

    m03-1-david.mp3      men's talk no. 3, line 1 (0 = the first), in the voice david
    w02-0-noa.mp3        the same for the women
    t-daniel-4.mp3       Tehillim: every voice has a psalm of its own, verse after verse
    index.json           what there is, for the game: lines of each talk and verses of each voice

The even lines are said by the voices of side A and the odd ones by those of side B, so any two of
A and B can hold any talk. Never the voices of Elazar, Yehudah, the source quotes or the player.
Flowing speech, as in build_passing_words.py. No echo is put on them, and no two voices are mixed.
ASSUMPTION: the wording of the talk.

    BLUE_BUNDLE=<BlueV3 folder> python scripts/build_murmurs.py [NAME ...]   # default: what is missing

Needs what scripts/build_voice_he.py needs.
"""
import json
import os
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import build_voice_he as vh  # noqa: E402

OUT = vh.bv.ROOT / 'public' / 'sounds' / 'murmur'
MEN = (('jonathan', 'david', 'daniel-old'), ('daniel', 'ethan', 'jonathan-old'))
WOMEN = (('noa', 'tamar'), ('shira', 'yael'))
JOBS = 4  # processes at once
SEED = {'w01-0-tamar': 3, 't-jonathan-0': 2}  # name -> another take than the first

# each line: as written, and as it is said (ˈ before the stressed vowel)
M = [
    [('מתי הגעתם?', 'matˈaj higˈatem?'),
     ('אתמול בערב. הלכנו שלושה ימים.', 'ʔetmˈol baʔˈeʁev. halˈaχnu ʃloʃˈa jamˈim.'),
     ('ברוכים הבאים! בטח אתם עייפים.', 'bʁuχˈim habaʔˈim! bˈetaχ ʔatˈem ʔajefˈim.'),
     ('כשרואים את המקום הזה, שוכחים הכול.', 'kʃeʁoʔˈim ʔet hamakˈom hazˈe, ʃoχχˈim hakˈol.')],
    [('ואיפה אתם ישנים?', 'veʔˈejfo ʔatˈem jeʃenˈim?'),
     ('אצל אחי, ליד השילוח.', 'ʔˈetsel ʔaχˈi, lejˈad haʃilˈoaχ.'),
     ('יש מקום גם אצלנו. בואו אלינו!', 'jeʃ makˈom gam ʔetslˈenu. bˈoʔu ʔelˈenu!')],
    [('ואיך הילדים?', 'veʔˈeχ hajeladˈim?'),
     ('ברוך השם, גדלים. הגדול כבר לומד משנה.', 'baʁˈuχ haʃˈem, gdelˈim. hagadˈol kvaʁ lomˈed miʃnˈa.')],
    [('היה אצלכם גשם השנה?', 'hajˈa ʔetslaχˈem gˈeʃem haʃanˈa?'),
     ('הרבה, ברוך השם. השדות ירוקים.', 'haʁbˈe, baʁˈuχ haʃˈem. hasadˈot jeʁukˈim.'),
     ('גם אצלנו. והזיתים יפים מאוד.', 'gam ʔetslˈenu. vehazejtˈim jafˈim meʔˈod.')],
    [('ראית את העמודים? איזה יופי!', 'ʁaʔˈita ʔet haʔamudˈim? ʔˈejze jˈofi!'),
     ('בכל פעם אני מתרגש מחדש.', 'beχˈol pˈaʔam ʔanˈi mitʁagˈeʃ meχadˈaʃ.')],
    [('מאיפה עולים לעזרה?', 'meʔˈejfo ʔolˈim laʔazaʁˈa?'),
     ('ישר, ואחר כך במדרגות למעלה.', 'jaʃˈaʁ, veʔaχˈaʁ kaχ bamadʁegˈot lemˈaʔla.'),
     ('תודה! זאת הפעם הראשונה שלי כאן.', 'todˈa! zot hapˈaʔam haʁiʃonˈa ʃelˈi kan.')],
    [('אתה מחכה למישהו?', 'ʔatˈa meχakˈe lemˈiʃehu?'),
     ('לאבא שלי. הוא עולה לאט.', 'leʔˈaba ʃelˈi. hu ʔolˈe leʔˈat.'),
     ('בוא נחכה לו יחד.', 'bˈo neχakˈe lo jˈaχad.')],
    [('חמש עשרה מדרגות, כמו חמישה עשר שירי המעלות.', 'χamˈeʃ ʔesʁˈe madʁegˈot, kmo χamiʃˈa ʔasˈaʁ ʃiʁˈej hamaʔalˈot.'),
     ('ועליהן עומדים הלויים בשמחת בית השואבה.', 'vaʔalejhˈen ʔomdˈim halvijˈim besimχˈat bet haʃoʔevˈa.')],
    [('שמעת את הלויים אתמול?', 'ʃamˈaʔta ʔet halvijˈim ʔetmˈol?'),
     ('שמעתי. לא רציתי שזה ייגמר.', 'ʃamˈaʔti. lo ʁatsˈiti ʃeze jigamˈeʁ.')],
    [('סבא שלי סיפר לי על המקום הזה.', 'sˈaba ʃelˈi sipˈeʁ li ʔal hamakˈom hazˈe.'),
     ('ואתה תספר לנכדים שלך.', 'veʔatˈa tesapˈeʁ laneχadˈim ʃelχˈa.')],
    [('מה אתה מביא היום?', 'ma ʔatˈa mevˈi hajˈom?'),
     ('קרבן תודה. חזרתי בשלום מהים.', 'koʁbˈan todˈa. χazˈaʁti beʃalˈom mehajˈam.'),
     ('ברוך השם! אז יש לך הרבה לחם.', 'baʁˈuχ haʃˈem! ʔaz jeʃ leχˈa haʁbˈe lˈeχem.'),
     ('ארבעים חלות. בוא לאכול איתנו!', 'ʔaʁbaʔˈim χalˈot. bˈo leʔeχˈol ʔitˈanu!')],
    [('נתת כבר את מחצית השקל?', 'natˈata kvaʁ ʔet maχatsˈit haʃˈekel?'),
     ('כן, עוד באדר, אצלנו בעיר.', 'ken, ʔod beʔadˈaʁ, ʔetslˈenu baʔˈiʁ.')],
    [('בוא נעמוד כאן, מפה רואים טוב.', 'bˈo naʔamˈod kan, mipˈo ʁoʔˈim tov.'),
     ('עוד רגע. אני רוצה להגיד עוד פרק תהילים.', 'ʔod ʁˈega. ʔanˈi ʁotsˈe lehagˈid ʔod pˈeʁek tehilˈim.')],
    [('מה למדתם היום?', 'ma lamˈadetem hajˈom?'),
     ('על שלושה דברים העולם עומד.', 'ʔal ʃloʃˈa dvaʁˈim haʔolˈam ʔomˈed.'),
     ('על התורה, ועל העבודה, ועל גמילות חסדים.', 'ʔal hatoʁˈa, veʔˈal haʔavodˈa, veʔˈal gmilˈut χasadˈim.')],
]
W = [
    [('איזה יופי שבאת! כמה זמן לא התראינו.', 'ʔˈejze jˈofi ʃebˈat! kˈama zman lo hitʁaʔˈinu.'),
     ('מאז סוכות. בואי, נעמוד יחד.', 'meʔˈaz sukˈot. bˈoʔi, naʔamˈod jˈaχad.')],
    [('מה שלום אמא?', 'ma ʃlom ʔˈima?'),
     ('יותר טוב, ברוך השם. היא ביקשה שאתפלל עליה.', 'jotˈeʁ tov, baʁˈuχ haʃˈem. hi bikʃˈa ʃeʔetpalˈel ʔalˈeha.'),
     ('גם אני אתפלל. איך קוראים לה?', 'gam ʔanˈi ʔetpalˈel. ʔeχ koʁʔˈim la?'),
     ('מרים בת חנה.', 'miʁjˈam bat χanˈa.')],
    [('הילדה נרדמה סוף סוף?', 'hajaldˈa niʁdemˈa sof sof?'),
     ('כן, אצל סבתא. כל הדרך היא שרה.', 'ken, ʔˈetsel sˈavta. kol hadˈeʁeχ hi ʃaʁˈa.')],
    [('הבאת את הקינים?', 'hevˈet ʔet hakinˈim?'),
     ('כן. שמתי את הכסף בשופר, ועכשיו אני מחכה.', 'ken. sˈamti ʔet hakˈesef baʃofˈaʁ, veʔaχʃˈav ʔanˈi meχakˈa.')],
    [('אני מתפללת בשקט, כמו חנה.', 'ʔanˈi mitpalˈelet beʃˈeket, kmo χanˈa.'),
     ('רק השפתיים זזות, והלב מדבר.', 'ʁak hasfatˈajim zazˈot, vehalˈev medabˈeʁ.')],
    [('ראית את השערים? הכול זהב!', 'ʁaʔˈit ʔet haʃeʔaʁˈim? hakˈol zahˈav!'),
     ('חוץ מהשער של ניקנור. הוא מנחושת.', 'χuts mehaʃˈaʔaʁ ʃel nikanˈoʁ. hu mineχˈoʃet.')],
    [('מאיפה באתם?', 'meʔˈejfo bˈatem?'),
     ('מחברון. יצאנו אתמול, לפני הזריחה.', 'meχevʁˈon. jatsˈanu ʔetmˈol, lifnˈej hazʁiχˈa.'),
     ('ברוכים הבאים לירושלים!', 'bʁuχˈim habaʔˈim liʁuʃalˈajim!')],
]


# Tehillim: every voice has a psalm of its own, from its beginning
T = {
    'jonathan': [  # 24
        'ledavˈid mizmˈoʁ. lahaʃˈem haʔˈaʁets umloʔˈa, tevˈel vejoʃvˈej va.',
        'ki hu ʔal jamˈim jesadˈa, veʔˈal nehaʁˈot jeχonenˈeha.',
        'mi jaʔalˈe vehˈaʁ haʃˈem, umˈi jakˈum bimkˈom kodʃˈo.',
        'nekˈi χapˈajim uvˈaʁ levˈav, ʔaʃˈeʁ lo nasˈa laʃˈav nafʃˈi, velˈo niʃbˈa lemiʁmˈa.',
        'jisˈa vʁaχˈa meʔˈet haʃˈem, utsdakˈa meʔelokˈej jiʃʔˈo.',
        'ze doʁ doʁʃˈav, mevakʃˈej fanˈeχa jaʔakˈov, sˈela.',
        'seʔˈu ʃeʔaʁˈim ʁaʃejχˈem, vehinasʔˈu pitχˈej ʔolˈam, vejavˈo mˈeleχ hakavˈod.'],
    'daniel': [  # 48
        'ʃiʁ mizmˈoʁ livnˈej kˈoʁaχ.',
        'gadˈol haʃˈem umhulˈal meʔˈod, beʔˈiʁ ʔelokˈejnu haʁ kodʃˈo.',
        'jefˈe nof mesˈos kol haʔˈaʁets, haʁ tsijˈon jaʁketˈej tsafˈon, kiʁjˈat mˈeleχ ʁav.',
        'ʔelokˈim beʔaʁmenotˈeha nodˈa lemisgˈav.',
        'ki hinˈe hamlaχˈim noʔadˈu, ʔavʁˈu jaχdˈav.',
        'hˈema ʁaʔˈu ken tamˈahu, nivhalˈu neχpˈazu.',
        'ʁeʔadˈa ʔaχazˈatam ʃam, χil kajoledˈa.'],
    'david': [  # 92
        'mizmˈoʁ ʃiʁ lejˈom haʃabˈat.',
        'tov lehodˈot lahaʃˈem, ulezamˈeʁ leʃimχˈa ʔeljˈon.',
        'lehagˈid babˈokeʁ χasdˈeχa, veʔemunatχˈa balejlˈot.',
        'ʔalˈej ʔasˈoʁ vaʔalˈej nˈavel, ʔalˈej higajˈon beχinˈoʁ.',
        'ki simaχtˈani haʃˈem befoʔolˈeχa, bemaʔasˈej jadˈeχa ʔaʁanˈen.',
        'ma gadlˈu maʔasˈeχa haʃˈem, meʔˈod ʔamkˈu maχʃevotˈeχa.',
        'ʔiʃ bˈaʔaʁ lo jedˈa, uχsˈil lo javˈin ʔet zot.'],
    'ethan': [  # 81
        'lamnatsˈeaχ ʔal hagitˈit leʔasˈaf.',
        'haʁnˈinu lelokˈim ʔuzˈenu, haʁˈiʔu lelokˈej jaʔakˈov.',
        'seʔˈu zimʁˈa utnˈu tof, kinˈoʁ naʔˈim ʔim navˈel.',
        'tikʔˈu vaχˈodeʃ ʃofˈaʁ, bakˈese lejˈom χagˈenu.',
        'ki χok lejisʁaʔˈel hu, miʃpˈat lelokˈej jaʔakˈov.',
        'ʔedˈut bihosˈef samˈo, betsetˈo ʔal ʔˈeʁets mitsʁˈajim, sfat lo jadˈaʔti ʔeʃmˈa.',
        'hasiʁˈoti misˈevel ʃiχmˈo, kapˈav midˈud taʔavˈoʁna.'],
    'daniel-old': [  # 113
        'halelukˈa. halelˈu ʔavdˈej haʃˈem, halelˈu ʔet ʃem haʃˈem.',
        'jehˈi ʃem haʃˈem mevoʁˈaχ, meʔatˈa veʔˈad ʔolˈam.',
        'mimizʁˈaχ ʃˈemeʃ ʔad mevoʔˈo, mehulˈal ʃem haʃˈem.',
        'ʁam ʔal kol gojˈim haʃˈem, ʔal haʃamˈajim kvodˈo.',
        'mi kahaʃˈem ʔelokˈejnu, hamagbihˈi laʃˈavet.',
        'hamaʃpilˈi liʁʔˈot, baʃamˈajim uvaʔˈaʁets.',
        'mekimˈi meʔafˈaʁ dal, meʔaʃpˈot jaʁˈim ʔevjˈon.'],
    'jonathan-old': [  # 93
        'haʃˈem malˈaχ, geʔˈut lavˈeʃ. lavˈeʃ haʃˈem, ʔoz hitʔazˈaʁ, ʔaf tikˈon tevˈel, bal timˈot.',
        'naχˈon kisʔaχˈa meʔˈaz, meʔolˈam ʔˈata.',
        'nasʔˈu nehaʁˈot haʃˈem, nasʔˈu nehaʁˈot kolˈam, jisʔˈu nehaʁˈot doχjˈam.',
        'mikolˈot mˈajim ʁabˈim, ʔadiʁˈim miʃbeʁˈej jam, ʔadˈiʁ bamaʁˈom haʃˈem.',
        'ʔedotˈeχa neʔemnˈu meʔˈod, levejtχˈa naʔavˈa kˈodeʃ, haʃˈem leʔˈoʁeχ jamˈim.'],
}


def lines() -> dict:
    """name -> (text, ipa, voice, speed)"""
    out = {}
    for tag, talks, sides in (('m', M, MEN), ('w', W, WOMEN)):
        for t, talk in enumerate(talks):
            for i, (text, ipa) in enumerate(talk):
                for voice in sides[i % 2]:
                    out[f'{tag}{t:02}-{i}-{voice}'] = (text, ipa, voice, 1.1)
    for voice, verses in T.items():
        for i, ipa in enumerate(verses):
            out[f't-{voice}-{i}'] = ('', ipa, voice, .95)
    return out


def record(job: list) -> None:
    """These lines, in a process of its own: (name, ipa, voice, speed)."""
    from blue_onnx import load_text_to_speech, load_voice_style
    b = Path(os.environ['BLUE_BUNDLE'])
    tts, styles = load_text_to_speech(str(b / 'onnx')), {}
    for n, ipa, voice, speed in job:
        name = voice.removesuffix(vh.OLD)
        if name not in styles:
            styles[name] = load_voice_style([str(b / 'voices' / f'{name}.json')])
        np.random.seed(SEED.get(n, 1))
        w, _ = tts(ipa, lang='he', style=styles[name], total_step=14, speed=speed, text_is_phonemes=True, silence_duration=.12)
        w = vh.finish(np.asarray(w).reshape(-1), tts.sample_rate)
        for left in (2, 1, 0):  # (the ageing filter crashes ffmpeg now and then)
            r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(tts.sample_rate), '-ac', '1', '-i', '-',
                                '-af', vh.AGED if voice.endswith(vh.OLD) else 'anull', '-ar', '32000', '-b:a', '48k', str(OUT / f'{n}.mp3')],
                               input=w.astype('<f4').tobytes(), check=not left)
            if not r.returncode:
                break


def main() -> None:
    all_ = lines()
    OUT.mkdir(parents=True, exist_ok=True)
    for f in OUT.glob('*.mp3'):
        if f.stem not in all_:
            f.unlink()
    todo = sys.argv[1:] or [n for n in all_ if not (OUT / f'{n}.mp3').exists()]
    os.environ.setdefault('ORT_NUM_THREADS', '3')
    with ProcessPoolExecutor(JOBS) as ex:
        list(ex.map(record, [[(n, *all_[n][1:]) for n in todo[i::JOBS]] for i in range(JOBS)]))
    index = {'men': [len(t) for t in M], 'women': [len(t) for t in W], 'tehillim': {v: len(x) for v, x in T.items()}}
    (OUT / 'index.json').write_text(json.dumps(index))
    if os.environ.get('LINES_OUT'):  # for checking with speech recognition
        Path(os.environ['LINES_OUT']).write_text(json.dumps(all_, ensure_ascii=False), encoding='utf-8')
    print(len(todo), 'recorded,', len(all_), 'in all')


if __name__ == '__main__':
    main()
