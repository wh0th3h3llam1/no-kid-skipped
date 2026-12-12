import { Link } from 'react-router-dom';
import { WorkshopScene } from '../ui/SceneSlot';
import { PublicHeader } from '../ui/Chrome';
import { useStepTriggers } from '../ui/smooth';
import { Icon } from '../ui/Icon';
import { TextAnimate } from '../cult';

export function Landing() {
  useStepTriggers([]);
  return (
    <div className="public landing">
      <a className="skip" href="#main">Skip to content</a>
      <WorkshopScene mode="landing" />
      <PublicHeader />
      <main id="main" className="story">
        <section className="stop stop-hero" data-step="hero">
          <div className="plate plate-hero on-night">
            <TextAnimate lines={['One wish.', 'Many helping hands.']} />
            <p className="lede">WishRelay passes your wish along: five elves find toy programs and fill in the forms. You approve every step.</p>
            <div className="row"><Link className="btn btn-dark" to="/start">Get help</Link><a className="btn btn-ghost" href="#private">See what stays private</a></div>
            <p className="small">Demo data: a synthetic family in ZIP 94103.</p>
          </div>
        </section>
        <section className="stop" data-step="find"><div className="plate"><h2>Scout reads the official pages</h2><p>211, Toys for Tots, Angel Tree, churches, fire stations, school districts. Every rule comes back with its quote.</p></div></section>
        <section className="stop" data-step="check"><div className="plate"><h2>No quote, no stamp</h2><p>The xAI API checks every record before you see it. A rule without the page's own words goes back to Scout.</p></div></section>
        <section className="stop" data-step="disclose" id="private"><div className="plate"><h2>Grok sees the basics, not your family</h2><p>ZIP code, kids' age bands, income range and how you travel. Names, address, documents and your story stay in 1Password.</p></div></section>
        <section className="stop" data-step="approve"><div className="plate"><h2>It fills the form. You send it.</h2><p>Form Elf fills every box from 1Password, then stops. You read the finished form and press the button.</p></div></section>
        <section className="stop" data-step="watch"><div className="plate"><h2>Quiet until something changes</h2><p>Notifier Elf messages you when you're selected, when a pickup time changes, or when a program opens.</p></div></section>
        <section className="stop" data-step="second">
          <div className="plate">
            <h2>Can't make pickup?</h2>
            <p>Say so in one tap. You get a message ready to send to the program, and Scout looks for another one.</p>
            <div className="row"><Link className="btn btn-dark" to="/start">Get help <Icon name="arrow" size={16} /></Link></div>
          </div>
        </section>
        <footer className="foot">
          <p>WishRelay. Built with Grok Bot, the xAI API, 1Password for Agents and 1Password Environments. Programs and families shown are demo data.</p>
          <p className="small">The snow globe is procedural geometry, no third-party models. Elf status orbs: thinking-orbs (MIT). Chat list pattern adapted from Magic UI Animated List (MIT). Interface details adapted from Cult UI (MIT).</p>
        </footer>
      </main>
    </div>
  );
}
