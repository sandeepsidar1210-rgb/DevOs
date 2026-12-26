import { useState } from "react";
import { Text, View } from "react-native";
import { GOAL_CATEGORIES } from "../../../../shared/options";
import type { Goal } from "../../../../shared/daily";
import { Choices, DateNav, Field, GoalList, LinkButton, Meter, Page, Sheet, s } from "../../components/daily";
import { formKey, useDaily, useWrite } from "../../lib/daily";
import { label } from "../../lib/calendar";
import { Action, ui } from "../../ui";

function Editor({ goal, date, close }: { goal?: Goal; date: string; close: () => void }) {
  const [title, setTitle] = useState(goal?.title ?? "");
  const [category, setCategory] = useState<Goal["category"]>(goal?.category ?? "DSA");
  const [requestId] = useState(formKey);
  const write = useWrite("goals");
  function submit() {
    const data = { title, category };
    if (goal) return write.save({ op: "edit", id: goal.id, before: { title: goal.title, category: goal.category }, data }, close);
    return write.save({ op: "create", requestId, data: { ...data, date } }, close);
  }
  return <Sheet title={goal ? "Edit goal" : "New goal"} close={close} busy={write.busy}>
    <Text style={s.kicker}>{label(date)}</Text>
    <Field title="What will you finish?" placeholder="Review binary search" value={title} onChangeText={setTitle} autoFocus/>
    <Choices title="Category" values={GOAL_CATEGORIES} selected={category} pick={setCategory}/>
    {write.error && <Text accessibilityRole="alert" style={ui.error}>{write.error}</Text>}
    <Action title={goal ? "Save changes" : "Create goal"} busy={write.busy} onPress={submit}/>
  </Sheet>;
}

export default function Goals() {
  const [day, setDay] = useState<string>();
  const [draft, setDraft] = useState<{ date: string; goal?: Goal }>();
  const query = useDaily("goals", day);
  return <>
    <Page title="Goals" query={query} action={<LinkButton title="+ New goal" onPress={() => setDraft({ date: query.data!.date })}/>}>
      {plan => <>
        <DateNav date={plan.date} today={plan.today} future change={value => setDay(value === plan.today ? undefined : value)}/>
        <GoalList goals={plan.goals} edit={goal => setDraft({ goal, date: plan.date })}/>
        <View style={[ui.panel, s.highlight]}>
          <Text style={s.kicker}>All plans</Text>
          <Text style={s.number}>{plan.completed} of {plan.total} complete</Text>
          <Meter value={plan.completed} target={plan.total}/>
        </View>
      </>}
    </Page>
    {draft && <Editor {...draft} close={() => setDraft(undefined)}/>}
  </>;
}
