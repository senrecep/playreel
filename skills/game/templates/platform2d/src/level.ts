// The level as rows of letters: # ground, @ start, E exit, o coin, ^ spikes, F flag. tests/bot.ts proves that it has a way. All rows are equally long.
/** Pixels, as JUMP.tile in levels.ts. sim.ts cannot read that one while it loads, because the two files need each other. The bot compares them. */
export const TILE = 48;
export const LEVEL = [
  '                                                                        ',
  '                                                                        ',
  '                                                                        ',
  '                                                      o                 ',
  '                         o                        o  ###                ',
  '                     o  ###                       ##     o              ',
  '                    ###                  oo    ##        ##             ',
  '            o    ##          F         ######                         E ',
  '@     o   #     #   ^^  o   ###     ############    ^^        o   ######',
  '#############  ###########  ##############################  ####  ######',
  '#############  ###########  ##############################  ####  ######',
];
