import { wait } from './lib.mjs';
const tab=(name)=>async(p)=>{await p.locator('.app-tab-navigation .app-tab',{hasText:name}).click();await wait(p,900);};
const home=async(p)=>{await p.evaluate(()=>{});await p.locator('.app-tab-navigation .app-tab',{hasText:'Home'}).click();await wait(p,600);};
export const SCREENS={
  home:tab('Home'),
  training:async p=>{await tab('Training')(p);await p.getByRole('tab',{name:'Sessions'}).click();await wait(p,600);},
  exercises:async p=>{await tab('Training')(p);await p.getByRole('tab',{name:'Exercises'}).click();await wait(p,900);},
  exercise:async p=>{await SCREENS.exercises(p);await p.locator('.exercise-list-open:visible').first().click();await wait(p,1500);},
  social:async p=>{await tab('Social')(p);await p.getByRole('tab',{name:'Feed'}).click();await wait(p,900);},
  friends:async p=>{await tab('Social')(p);await p.getByRole('tab',{name:/^Friends/}).click();await wait(p,900);},
  friendProfile:async p=>{await SCREENS.social(p);await p.locator('.friends-rail-person').first().click();await wait(p,1800);},
  body:tab('Body'),
  profile:async p=>{await tab('Home')(p);await p.locator('.profile-button:visible').first().click();await wait(p,1500);},
  collection:async p=>{await SCREENS.profile(p);await p.locator('.profile-collection-button').first().click();await wait(p,1800);},
  settings:async p=>{await tab('Home')(p);await p.locator('button[aria-label="Settings"]:visible').first().click();await wait(p,900);},
  notifications:async p=>{await tab('Home')(p);await p.locator('.follow-notification-button:visible').first().click();await wait(p,1200);},
  startMenu:async p=>{await tab('Home')(p);await p.locator('.app-tab-start').first().click();await wait(p,700);},
  daySheet:async p=>{await SCREENS.training(p);await p.locator('.calendar-day.trained:visible').last().click();await wait(p,900);},
  live:async p=>{await home(p);await p.locator('.pulse-button.primary',{hasText:'Start workout'}).first().click();await wait(p,1500);},
};
for(const g of ['Training','Appearance','Notifications','Account & privacy','Data & connections','Help & about'])
  SCREENS['settings-'+g.split(' ')[0].toLowerCase()]=async p=>{await SCREENS.settings(p);await p.locator('.settings-category-card',{hasText:g}).first().click();await wait(p,900);};
SCREENS.live2=async p=>{await p.locator('.pulse-button.primary',{hasText:/Start workout|Resume/}).first().click();await wait(p,1500);const b=p.locator('.live-workout-sheet button[aria-label^="Complete set"]:visible').first();await b.click();await wait(p,1200);};
SCREENS.liveEdit=async p=>{await SCREENS.live2(p);await p.locator('.live-workout-sheet button[aria-label^="Edit weight for set"]').last().click();await wait(p,900);};
SCREENS.picker=async p=>{await SCREENS.live2(p);await p.locator('.live-workout-sheet .add-exercise-button').click();await wait(p,1500);};
SCREENS.liveMenu=async p=>{await SCREENS.live2(p);await p.locator('.live-workout-options').click();await wait(p,900);};
SCREENS.weekly=async p=>{await SCREENS.notifications(p);};
SCREENS.block=async p=>{await tab('Home')(p);await p.locator('.training-block-home:visible').first().click();await wait(p,1500);};
SCREENS.cardioForm=async p=>{await SCREENS.training(p);await p.locator('button:visible',{hasText:'Log cardio'}).first().click();await wait(p,1200);};
SCREENS.cardioTrend=async p=>{await SCREENS.training(p);await p.locator('.cardio-week-strip-trend').click();await wait(p,1500);};
SCREENS.split=async p=>{await tab('Home')(p);await p.locator('button:visible',{hasText:/^Edit split$/}).first().click();await wait(p,1500);};
SCREENS.weighin=async p=>{await tab('Body')(p);await p.locator('button:visible',{hasText:'Log weigh-in'}).first().click();await wait(p,900);};
SCREENS.review=async p=>{await SCREENS.notifications(p);const r=p.locator('dialog[open] button',{hasText:/review/i}).first();for(let i=0;i<4&&!(await r.count());i++){await p.locator('dialog[open] button[aria-label^="Next notifications"]').click();await wait(p,300);}await r.click();await wait(p,1000);};
SCREENS.finish=async p=>{await SCREENS.live2(p);await p.locator('.live-workout-header button',{hasText:'Finish'}).click();await wait(p,1000);};
SCREENS.comments=async p=>{await SCREENS.social(p);await p.locator('.discussion-comments-button:visible').nth(1).click();await wait(p,1200);};
SCREENS.tips=async p=>{await tab('Home')(p);await p.locator('.home-tip-button:visible').click();await wait(p,900);};
SCREENS.qr=async p=>{await SCREENS.friends(p);await p.locator('.friend-invite-chip').click();await wait(p,900);};
SCREENS.editProfile=async p=>{await SCREENS.profile(p);await p.locator('[aria-label="Edit profile"]').click();await wait(p,900);};
SCREENS.videos=async p=>{await tab('Home')(p);await p.locator('[aria-label="Video logger"]:visible').click();await wait(p,900);};
